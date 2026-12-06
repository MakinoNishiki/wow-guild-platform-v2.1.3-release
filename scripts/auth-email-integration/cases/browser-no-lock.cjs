// 本机真实Chrome/SDK，Auth HTTP沿用合成夹具；不声称原生/生产集成。
async page => {
  const passed=[];
  const check=(value,name)=>{if(!value)throw new Error(name);passed.push(name);};
  const browser=page.context().browser();
  const blocked=await browser.newContext();
  await blocked.addInitScript(()=>Object.defineProperty(Object.getPrototypeOf(navigator),'locks',{get:()=>undefined,configurable:true}));
  const secure=await browser.newContext();
  for(const context of [blocked,secure])await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const mutating=[];
  blocked.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(['/auth/v1/signup','/auth/v1/recover','/auth/v1/resend','/auth/v1/verify','/auth/v1/reauthenticate'].includes(path)
      ||path==='/auth/v1/user'&&req.method()==='PUT')mutating.push(req.method()+' '+path);
  });
  try{
    const a=await blocked.newPage(),b=await blocked.newPage();
    await a.goto('http://127.0.0.1:18229/?auth=login');await a.waitForFunction(()=>AuthEmailUI.enabled());
    await a.locator('#authLoginForm .auth-switch a').click();
    await a.locator('#regEmail').fill('no-lock-'+Date.now()+'@example.test');await a.locator('#regPassword').fill('NoLockpass123');
    await a.locator('#authRegisterBtn').click();await a.waitForFunction(()=>document.getElementById('authError').textContent.includes('浏览器'));
    check(mutating.length===0,'unsupported_browser_registration_stops_before_native_request');
    await b.goto('http://127.0.0.1:18229/?auth=login');await b.waitForFunction(()=>AuthEmailUI.enabled());
    await b.locator('#authEmail').fill('existing@example.test');await b.locator('#authPassword').fill('Oldpass123');
    await b.locator('#authLoginBtn').click();await b.locator('#authOverlay').waitFor({state:'hidden'});
    check(await b.evaluate(()=>!!CloudSync.getCachedUser()),'unsupported_browser_existing_login_still_works');
    await b.locator('#userMenuTrigger').click();await b.locator('#userMenuDropdown button').filter({hasText:'账号设置'}).click();
    await b.locator('.uc-tab[data-tab="password"]').click();
    await b.locator('#ucPwCurrent').fill('Oldpass123');await b.locator('#ucPwNew').fill('NoLockpass456');await b.locator('#ucPwConfirm').fill('NoLockpass456');
    await b.locator('#ucPwSubmitBtn').click();await b.waitForFunction(()=>document.getElementById('ucPwHint').textContent.includes('浏览器'));
    await b.locator('#ucRecoverPassword').click();await b.locator('#authRecoveryEmail').fill('existing@example.test');await b.locator('#authEmailSubmit').click();
    await b.waitForFunction(()=>document.getElementById('authEmailHint').textContent.includes('浏览器'));
    check(mutating.length===0,'unsupported_browser_password_and_recovery_do_not_mutate_auth');
    check(await b.evaluate(()=>CloudSync.getCachedUser().id===JSON.parse(localStorage.getItem('wow_raid_supabase')).user.id),'unsupported_browser_keeps_existing_identity');
    const first=await secure.newPage(),second=await secure.newPage();
    for(const tab of [first,second]){await tab.goto('http://127.0.0.1:18229/?auth=login');await tab.waitForFunction(()=>AuthEmailUI.enabled());}
    check(await first.evaluate(()=>typeof navigator.locks?.request==='function'),'supported_browser_has_real_weblocks');
    await first.locator('#authLoginForm .auth-switch a').click();await first.locator('#regEmail').fill('lock-'+Date.now()+'@example.test');
    await first.locator('#regPassword').fill('Lockpass123');await first.locator('#authRegisterBtn').click();await first.locator('#authEmailPanel').waitFor({state:'visible'});
    let arrived,release;const waiting=new Promise(resolve=>{arrived=resolve;}),gate=new Promise(resolve=>{release=resolve;});
    await first.route('**/auth/v1/user',async route=>{const response=await route.fetch();arrived();await gate;await route.fulfill({response});},{times:1});
    await first.locator('#authEmailCode').fill('012345');await first.locator('#authEmailSubmit').click();await waiting;
    await second.locator('#authEmail').fill('existing@example.test');await second.locator('#authPassword').fill('Oldpass123');await second.locator('#authLoginBtn').click();
    release();
    await second.waitForFunction(()=>CloudSync.getCachedUser()?.id==='00000000-0000-4000-8000-000000000001');
    await first.waitForFunction(()=>JSON.parse(localStorage.getItem('wow_raid_supabase')||'null')?.user.id==='00000000-0000-4000-8000-000000000001');
    check(true,'supported_weblocks_serializes_delayed_registration_and_b_login');
    return{environment:'real_browser_synthetic_auth',passed:passed.length,checks:passed,native_auth_integration:false};
  }finally{await blocked.close();await secure.close();}
}
