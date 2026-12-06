async page => {
  const checks=[], errors=[];
  const check=(value,name)=>{if(!value)throw new Error(name);checks.push(name);};
  page.on('pageerror',error=>errors.push(error.name));
  await page.goto('http://127.0.0.1:18229/?auth=login');
  await page.waitForFunction(()=>AuthEmailUI.enabled());
  await page.locator('#authLoginForm .auth-switch a').click();
  const email='edit-'+Date.now()+'@example.test';
  await page.locator('#regEmail').fill(email); await page.locator('#regPassword').fill('Editpass123');
  await page.locator('#authRegisterBtn').click(); await page.locator('#authEmailPanel').waitFor({state:'visible'});
  await page.locator('#authEmailEdit').click(); await page.locator('#authRegisterForm').waitFor({state:'visible'});
  check(await page.locator('#regPassword').inputValue()==='', 'edit_email_clears_password');
  check(await page.locator('#regEmail').inputValue()===email,'edit_email_preserves_address_for_correction');
  await page.goto('http://127.0.0.1:18229/?auth=login'); await page.waitForFunction(()=>AuthEmailUI.enabled());
  await page.locator('#authLoginForm .auth-switch a').click(); await page.locator('#regEmail').fill(email);
  const before=await (await page.request.get('http://127.0.0.1:18228/__fixture/metrics')).json();
  await page.locator('#authEmailResume').click(); await page.locator('#authEmailPanel').waitFor({state:'visible'});
  const after=await (await page.request.get('http://127.0.0.1:18228/__fixture/metrics')).json();
  check(after.sends===before.sends,'resume_after_reload_does_not_send_or_store_password');
  for (const [width,height] of [[1366,768],[1920,1080]]) {
    await page.setViewportSize({width,height});
    const box=await page.locator('#authEmailPanel').boundingBox();
    check(box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height,'desktop_otp_layout_'+width);
  }
  await page.locator('#authEmailCode').fill('012345'); await page.locator('#authEmailSubmit').click();
  await page.locator('#authOverlay').waitFor({state:'hidden'});
  await page.locator('#userMenuTrigger').click(); await page.locator('#userMenuDropdown button').filter({hasText:'退出登录'}).click();
  await page.locator('#iaLoginBtn').click(); await page.locator('#authForgotPassword').click();
  await page.locator('#authRecoveryEmail').fill(email); await page.locator('#authEmailSubmit').click();
  await page.locator('#authEmailCode').fill('012345'); await page.locator('#authEmailSubmit').click();
  await page.locator('#authRecoveryNew').waitFor({state:'visible'});
  await page.reload(); await page.waitForFunction(()=>AuthEmailUI.enabled());
  check(await page.evaluate(()=>!CloudSync.getCachedUser()&&!localStorage.getItem('wow_raid_supabase')),'recovery_reload_never_restores_main_session');
  await page.locator('#iaLoginBtn').click(); await page.locator('#authForgotPassword').click();
  await page.request.post('http://127.0.0.1:18228/__fixture/control',{data:{failSend:true}});
  await page.locator('#authRecoveryEmail').fill('unknown@example.test'); await page.locator('#authEmailSubmit').click();
  await page.waitForFunction(()=>document.getElementById('authEmailHint').textContent.includes('频繁'));
  check(await page.locator('#authRecoveryEmail').isVisible(),'send_429_keeps_retryable_form');
  await page.request.post('http://127.0.0.1:18228/__fixture/control',{data:{failSend:false}});
  check(errors.length===0,'edge_flows_no_page_script_errors');
  const template=await page.request.get('http://127.0.0.1:18229/auth-email/req227-v1/confirmation.html');
  check(template.status()===200 && template.headers()['cache-control'].includes('immutable'),'actual_http_template_route');
  return {passed:checks.length,checks,pageErrors:errors};
}
