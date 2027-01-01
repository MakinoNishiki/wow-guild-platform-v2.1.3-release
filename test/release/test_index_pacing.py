"""Measure the sender, not the time a delayed consumer takes to return."""
import gzip
import http.server
import io
from pathlib import Path
import random
import runpy
import socket
import threading
import time
import unittest
from unittest.mock import Mock

ROOT = Path(__file__).resolve().parents[2]
read_index = runpy.run_path(str(ROOT / 'scripts/release/pace-index.py'))['read_index']


class IndexPacing(unittest.TestCase):
    def read(self, payload, *, encoding='gzip', length=None, head_rate='245760', get_rate='245760'):
        writes = []
        requests = []

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def remember(self):
                requests.append((self.command, self.path, self.headers['Accept-Encoding'],
                                 self.headers['User-Agent']))

            def do_HEAD(self):
                self.remember()
                self.send_response(200)
                if head_rate:
                    self.send_header('X-WB-Index-Pace', head_rate)
                self.end_headers()

            def do_GET(self):
                self.remember()
                self.connection.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, 4096)
                self.send_response(200)
                if get_rate:
                    self.send_header('X-WB-Index-Pace', get_rate)
                self.send_header('Content-Encoding', encoding)
                self.send_header('Content-Length', str(length or len(payload)))
                self.end_headers()
                for offset in range(0, len(payload), 4096):
                    chunk = payload[offset:offset+4096]
                    self.wfile.write(chunk)
                    writes.append((time.monotonic(), len(chunk)))

        with http.server.HTTPServer(('127.0.0.1', 0), Handler) as server:
            worker = threading.Thread(target=server.serve_forever, args=(0.02,), daemon=True)
            worker.start()
            output = io.BytesIO()
            # Exercise real loopback TCP without an external certificate or DNS.
            context = Mock()
            context.wrap_socket.side_effect = lambda sock, **kwargs: sock.dup()
            try:
                metrics = read_index(context, '127.0.0.1', server.server_port, output)
            finally:
                server.shutdown()
                worker.join(timeout=3)
                self.assertFalse(worker.is_alive())
                methods = ['HEAD', 'GET'] if head_rate == '245760' else ['HEAD']
                self.assertEqual(requests, [(method, '/trading-post/wardrobe/index.json?wb-pace=1',
                                            'gzip', 'WoWButler-Index-Verify/1') for method in methods])
        if encoding == 'gzip':
            total, duration_ms, peak = metrics
            self.assertEqual(total, len(payload))
            self.assertGreaterEqual(duration_ms, 1000 * len(payload) / (96 * 1024) - 1)
            self.assertGreaterEqual(peak, min(len(payload), 8192))
            self.assertLessEqual(peak, 96 * 1024)
        else:
            self.assertIsNone(metrics)
        return output.getvalue(), writes

    def test_unconfirmed_lane_rejected(self):
        for stage in ['head_rate', 'get_rate']:
            for value in ['', '245761']:
                with self.subTest(stage=stage, rate=value):
                    with self.assertRaisesRegex(ValueError, 'not confirmed'):
                        self.read(b'small', **{stage: value})

    def test_sender_does_not_finish_in_a_single_burst(self):
        encoded = gzip.compress(random.Random(55).randbytes(384 * 1024))
        data, writes = self.read(encoded)
        self.assertEqual(data, b'200 gzip\n' + encoded)
        # 96 KiB/s plus both TCP buffers and platform-dependent overhead.
        peak = max(sum(n for stamp, n in writes if start <= stamp < start+1)
                   for start, _ in writes)
        self.assertLess(peak, 240 * 1024)
        self.assertGreater(writes[-1][0] - writes[0][0], 1.5)

    def test_no_uncompressed_body_or_truncated_gzip(self):
        data, _ = self.read(b'small', encoding='identity')
        self.assertEqual(data, b'200 -\n')
        with self.assertRaisesRegex(ValueError, 'truncated'):
            self.read(b'short', length=55)


if __name__ == '__main__':
    unittest.main()
