"""清理只用合成文件与Docker替身；不连接Docker/生产，不读取真实配置。"""
import hashlib
from contextlib import nullcontext, redirect_stdout
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('req227_final_cleanup',ROOT/'scripts/auth-email-integration/cleanup.py')
c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)

class CleanupTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='req227-cleanup-test-')
        self.root=Path(self.temp.name).resolve();self.addCleanup(self.temp.cleanup)

    def test_exact_path_rejects_parent_escape_and_symlink(self):
        target=self.root/'owned';self.assertEqual(c.checked(target,self.root),target)
        with self.assertRaises(ValueError):c.checked(self.root/'..'/'foreign',self.root)
        with patch.object(Path,'is_symlink',return_value=True):
            with self.assertRaises(ValueError):c.checked(target,self.root)

    def test_tree_accepts_exact_files_but_preserves_changed_or_foreign_content(self):
        folder=self.root/'owned';folder.mkdir();file=folder/'code.py';file.write_text('public-source')
        expected={'code.py':c.digest(file)};c.tree(folder,expected)
        file.write_text('local valid modification')
        with self.assertRaises(ValueError):c.tree(folder,expected)
        self.assertTrue(file.exists())

    def test_tree_rejects_unknown_files_and_empty_directories(self):
        folder=self.root/'owned';folder.mkdir();(folder/'foreign.txt').write_text('keep')
        with self.assertRaises(ValueError):c.tree(folder,{})
        (folder/'foreign.txt').unlink();(folder/'foreign-folder').mkdir()
        with self.assertRaises(ValueError):c.tree(folder,{})

    def test_tree_rejects_mounted_subtree_without_reading_it(self):
        folder=self.root/'owned';folder.mkdir()
        with self.assertRaises(ValueError):c.tree(folder,{},[folder/'mount'])

    def state_fixture(self):
        folder=self.root/'state';folder.mkdir()
        value={'project':next(iter(c.STATES.values())),'cohost':c.HOST,'context':'default',
               'images':{'auth':{'id':c.AUTH_ID},'db':{'id':c.IMAGES['postgres:17.6-alpine']},'node':{'id':c.IMAGES['node:22.16.0-alpine']}}}
        (folder/'compose.json').write_text('synthetic-sensitive-config-not-to-be-read');(folder/'state.json').write_text(json.dumps(value))
        value['compose_sha256']=c.digest(folder/'compose.json');(folder/'state.json').write_text(json.dumps(value))
        return folder,value

    def test_state_validation_does_not_parse_compose_credentials(self):
        folder,value=self.state_fixture();original=Path.read_text
        def read(path,*args,**kwargs):
            if path.name=='compose.json':raise AssertionError('Must not read private configuration')
            return original(path,*args,**kwargs)
        with patch.object(Path,'read_text',read):c.state(folder,value['project'],'default')

    def test_state_with_foreign_project_or_daemon_is_preserved(self):
        folder,value=self.state_fixture()
        with self.assertRaises(ValueError):c.state(folder,'req227auth_unrecognized','default')
        with self.assertRaises(ValueError):c.state(folder,value['project'],'other-context')

    def test_changed_state_configuration_is_preserved_even_with_original_mtime(self):
        folder,value=self.state_fixture();file=folder/'compose.json';attrs=file.stat()
        file.write_text('valid local modification');os.utime(file,ns=(attrs.st_atime_ns,attrs.st_mtime_ns))
        with self.assertRaises(ValueError):c.state(folder,value['project'],'default')

    def test_image_plan_preserves_preexisting_shared_and_auth_images(self):
        db,node=c.IMAGES.values()
        def docker(*args):
            if args[:2]==('image','ls'):return '\n'.join([db,node,c.AUTH_ID])
            return 'referencing-container' if 'ancestor='+node in args else ''
        values=c.image_plan(docker,{db},{db,node})
        self.assertEqual([v['status'] for v in values],['preexisting','shared'])
        self.assertNotIn(c.AUTH_ID,[v['id'] for v in values])

    def test_image_plan_selects_only_recorded_new_unreferenced_images(self):
        db,node=c.IMAGES.values();seen=[]
        def docker(*args):
            seen.append(args);return '\n'.join([db,node]) if args[:2]==('image','ls') else ''
        values=c.image_plan(docker,set(),{db,node})
        self.assertEqual([v['status'] for v in values],['candidate','candidate'])
        self.assertFalse(any(args[:2]==('image','rm') for args in seen))
        with self.assertRaises(ValueError):c.image_plan(docker,set(),{db})

    def test_remaining_project_volume_blocks_cleanup(self):
        def docker(*args):return 'remaining-volume' if args[:2]==('volume','ls') else ''
        with self.assertRaises(ValueError):c.no_project_resources(docker)

    def test_apply_removes_only_exact_image_without_pruning_parent_images(self):
        image=next(iter(c.IMAGES.values()));calls=[]
        class FakeDocker:
            context=None
            def __call__(self,*args):
                calls.append(args)
                if args==('context','show'):return 'default'
                if args[:2]==('context','inspect'):return '"unix:///var/run/docker.sock"'
                if args[0]=='info':return c.HOST
                if args[:2]==('image','rm'):
                    self_test.assertEqual(args,('image','rm','--no-prune',image))
                return ''
        self_test=self;item={'tag':'synthetic','id':image,'status':'candidate'}
        checkpoint=self.root/'checkpoint.json';checkpoint.write_text('{}');value={'containers':{}}
        with patch.multiple(c,TMP=self.root,CHECKPOINT=checkpoint,Docker=FakeDocker,safety_lock=nullcontext,mounts=lambda:set(),
                            checkpoint_read=lambda *a:value,checkpoint_plan=lambda *a:([],[item])), \
             patch.object(c.sys,'platform','linux'),patch.object(c.sys,'argv',['cleanup','--apply']), \
             patch.object(c.socket,'gethostname',return_value=c.HOST),redirect_stdout(io.StringIO()):
            c.main()
        self.assertEqual(item['status'],'removed')

    def test_partial_directory_cleanup_can_resume_without_deleted_manifest(self):
        folder=self.root/c.MAIN;folder.mkdir();file=folder/'remaining.txt';file.write_text('verified source')
        attrs=folder.stat();record={'name':c.MAIN,'device':attrs.st_dev,'inode':attrs.st_ino,'directory':True,
                                  'files':{'source-manifest.json':'already-deleted','remaining.txt':c.digest(file)}}
        value={'paths':[record],'containers':{},'before_images':[],'after_images':[]}
        with patch.object(c,'TMP',self.root):
            paths,images=c.checkpoint_plan(value,lambda *a:'',set())
            self.assertEqual(paths,[folder]);self.assertTrue(file.exists())
            (folder/'foreign.txt').write_text('retain')
            with self.assertRaises(ValueError):c.checkpoint_plan(value,lambda *a:'',set())

    def test_checkpoint_rejects_recreated_same_name_directory(self):
        folder=self.root/c.MAIN;folder.mkdir();attrs=folder.stat()
        record={'name':c.MAIN,'device':attrs.st_dev,'inode':attrs.st_ino+1,'directory':True,'files':{}}
        value={'paths':[record],'containers':{},'before_images':[],'after_images':[]}
        with patch.object(c,'TMP',self.root):
            with self.assertRaises(ValueError):c.checkpoint_plan(value,lambda *a:'',set())

    def test_apply_resumes_after_partial_recursive_delete_and_lost_main_manifest(self):
        folder=self.root/c.MAIN;folder.mkdir();manifest=folder/'source-manifest.json';manifest.write_text('synthetic')
        remaining=folder/'remaining.txt';remaining.write_text('retain until verified cleanup')
        attrs=folder.stat();record={'name':c.MAIN,'device':attrs.st_dev,'inode':attrs.st_ino,'directory':True,
                                  'files':{p.name:c.digest(p) for p in [manifest,remaining]}}
        value={'paths':[record],'containers':{},'before_images':[],'after_images':[]}
        checkpoint=self.root/'checkpoint.json';checkpoint.write_text('{}')
        class FakeDocker:
            context=None
            def __call__(self,*args):
                if args==('context','show'):return 'default'
                if args[:2]==('context','inspect'):return '"unix:///var/run/docker.sock"'
                if args[0]=='info':return c.HOST
                return ''
        def interrupted(path):manifest.unlink();raise OSError('Synthetic interruption')
        with patch.multiple(c,TMP=self.root,CHECKPOINT=checkpoint,Docker=FakeDocker,safety_lock=nullcontext,mounts=lambda:set(),
                            checkpoint_read=lambda *a:value),patch.object(c.sys,'platform','linux'), \
             patch.object(c.sys,'argv',['cleanup','--apply']),patch.object(c.socket,'gethostname',return_value=c.HOST):
            with patch.object(c.shutil,'rmtree',interrupted):
                with self.assertRaises(OSError):c.main()
            self.assertFalse(manifest.exists());self.assertTrue(remaining.exists());self.assertTrue(checkpoint.exists())
            with redirect_stdout(io.StringIO()):c.main()
        self.assertFalse(folder.exists());self.assertFalse(checkpoint.exists())

    def test_image_removal_failure_preserves_files_and_checkpoint_for_retry(self):
        image=next(iter(c.IMAGES.values()));file=self.root/'retained';file.write_text('retain')
        checkpoint=self.root/'checkpoint.json';checkpoint.write_text('{}')
        class FakeDocker:
            context=None
            def __call__(self,*args):
                if args==('context','show'):return 'default'
                if args[:2]==('context','inspect'):return '"unix:///var/run/docker.sock"'
                if args[0]=='info':return c.HOST
                if args[:2]==('image','rm'):raise RuntimeError('Synthetic image removal failure')
                return ''
        value={'containers':{}};item={'tag':'synthetic','id':image,'status':'candidate'}
        with patch.multiple(c,TMP=self.root,CHECKPOINT=checkpoint,Docker=FakeDocker,safety_lock=nullcontext,mounts=lambda:set(),
                            checkpoint_read=lambda *a:value,checkpoint_plan=lambda *a:([file],[item])), \
             patch.object(c.sys,'platform','linux'),patch.object(c.sys,'argv',['cleanup','--apply']), \
             patch.object(c.socket,'gethostname',return_value=c.HOST):
            with self.assertRaises(RuntimeError):c.main()
        self.assertTrue(file.exists());self.assertTrue(checkpoint.exists())

    def test_patch_copy_must_match_archive_and_preserves_extra_files(self):
        folder=self.root/'patch';folder.mkdir();archive=self.root/'patch.zip'
        with zipfile.ZipFile(archive,'w') as z:z.writestr('apply.py','public patch source')
        (folder/'apply.py').write_text('public patch source');c.patch_bundle(folder,archive)
        (folder/'valuable.txt').write_text('retain')
        with self.assertRaises(ValueError):c.patch_bundle(folder,archive)
        self.assertTrue((folder/'valuable.txt').exists())

    def test_bundle_validates_inventory_and_refuses_traversal(self):
        folder=self.root/'main';folder.mkdir();(folder/'code.js').write_text('public')
        (folder/'README-START.txt').write_text('synthetic bundle')
        manifest=[{'path':'code.js','sha256':c.digest(folder/'code.js')}]
        file=folder/'source-manifest.json';file.write_text(json.dumps(manifest))
        image=next(iter(c.IMAGES.values()))
        for name in ['images-before.txt','images-after.txt']:(folder/name).write_text(image+'\n')
        with patch.multiple(c,MANIFEST=c.digest(file),BACKUPS={},START_README_HASH=c.digest(folder/'README-START.txt')):
            before,after=c.main_bundle(folder);self.assertEqual(before,after)
        file.write_text(json.dumps([{'path':'../outside','sha256':'x'}]))
        with patch.object(c,'MANIFEST',c.digest(file)):
            with self.assertRaises(ValueError):c.main_bundle(folder)

    def test_image_inventory_rejects_arbitrary_content(self):
        file=self.root/'images.txt';file.write_text('not-an-image-id')
        with self.assertRaises(ValueError):c.inventory(file)

if __name__=='__main__':unittest.main()
