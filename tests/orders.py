"""Isolated simulated admin HTTP/browser regression: no hosted identities or orders."""
from playwright.sync_api import sync_playwright,expect
import subprocess,os,json,time,uuid,base64,datetime
from urllib.parse import urlparse
port=5178;origin=f'http://localhost:{port}'
env=dict(os.environ,VITE_SUPABASE_URL='https://orders.invalid',VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_mock')
server=subprocess.Popen(['node_modules/.bin/vite','--port',str(port),'--strictPort'],env=env)
uid=str(uuid.uuid4());now='2026-12-26T01:00:00+00:00'
user=dict(id=uid,email='staff@example.test',app_metadata={},user_metadata={},aud='authenticated',role='authenticated',is_anonymous=False,created_at=now)
def enc(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
token=enc({'alg':'HS256'})+'.'+enc({'sub':uid,'exp':int(time.time())+3600,'aal':'aal2','is_anonymous':False})+'.AAAA'
session=dict(access_token=token,refresh_token='fixture',token_type='bearer',expires_at=int(time.time())+3600,expires_in=3600,user=user)
rows=[]
for i in range(25):
 rows.append(dict(id=str(uuid.uuid4()),number=f'ORD-LOCAL-{i:02}',created_at=now,updated_at=now,name=f'Fixture customer {i:02}',phone='9876543210',email=None,item_count=2,total_paise='10990',method='cod' if i==0 else 'online',payment_status='pending' if i==0 else 'paid',status='confirmed',delivery_status='pending',attention=False,version=0,address=dict(recipient='Fixture customer',phone='9876543210',line1='Fixture street',city='Fixture city',region='Fixture state',postal_code='422001',country='IN'),subtotal_paise='10001',discount_paise='0',shipping_paise='123',tax_paise='767',fee_paise='99',shipment=None,allowed_actions=['process'],lines=[dict(id=str(uuid.uuid4()),name='Purchased fixture saree',sku='FIX-S',size='S',color='Blue',quantity=2,unit_price_paise='5000',subtotal_paise='10000',discount_paise='0',tax_paise='750',image_path=None)],payments=[dict(id=str(uuid.uuid4()),attempt=1,method='cod' if i==0 else 'online',status='pending_collection' if i==0 else 'captured',amount_paise='10990',review_required=False,created_at=now,updated_at=now)],history=[dict(status='confirmed',**{'from':'pending_payment'},note='Confirmed',created_at=now)],audit=[]))
state=dict(missing=False,lose=False); requests=[];seen={};errors=[]
def respond(route):
 req=route.request;key=urlparse(req.url).path.split('/')[-1]
 body=req.post_data_json if req.method=='POST' and req.post_data else {};code=200
 if req.method=='OPTIONS':data={}
 elif key=='admin_access':data=True
 elif key=='admin_order_metrics':
  if state['missing']:code=404;data={'code':'PGRST202','message':'not deployed'}
  else:data=dict(total=len(rows),new=0,confirmed=sum(x['status']=='confirmed' for x in rows),processing=sum(x['status']=='processing' for x in rows),packed=sum(x['status']=='packed' for x in rows),dispatched=sum(x['status']=='shipped' for x in rows),delivered=sum(x['status']=='delivered' for x in rows),cancelled=0,attention=0)
 elif key=='admin_orders':
  if state['missing']:code=404;data={'code':'PGRST202','message':'not deployed'}
  else:
   assert body['p_limit']==20;f=body['p_filters'];data_rows=[x for x in rows if (not f['search'] or f['search'].lower() in (x['name']+x['number']).lower()) and (not f['method'] or f['method']==x['method']) and (not f['status'] or f['status']==x['status']) and (not f['delivery'] or f['delivery']==x['delivery_status']) and (not f['payment'] or f['payment']==x['payment_status'])]
   off=body['p_offset'];data=dict(count=len(data_rows),rows=data_rows[off:off+20])
 elif key=='admin_order_detail':data=next((x for x in rows if x['id']==body['p_order']),None)
 elif key=='admin_fulfillment_update':
  requests.append(body);x=next(v for v in rows if v['id']==body['p_order']);keyid=body['p_operation'];action=body['p_action'];p=body['p_payload']
  assert set(body)=={'p_order','p_operation','p_version','p_updated_at','p_action','p_payload'}
  if keyid in seen:
   assert seen[keyid][0]==body;data=seen[keyid][1]
  else:
   assert body['p_version']==x['version'] and body['p_updated_at']==x['updated_at'] and action in x['allowed_actions']
   old=x['status'];od=x['delivery_status'];before=x['shipment'].copy() if x['shipment'] else None
   if action=='process':x.update(status='processing',allowed_actions=['pack'])
   elif action=='pack':x.update(status='packed',delivery_status='ready',allowed_actions=['details','dispatch'],shipment=dict(status='ready',courier=None,awb=None,tracking_url=None,dispatch_at=None,estimated_delivery_date=None,delivered_at=None,note=None))
   elif action=='dispatch':
    x.update(status='shipped',delivery_status='dispatched',allowed_actions=['details','in_transit','delivered'])
    x['shipment'].update(status='dispatched',courier=p['courier'],awb=p['awb'],tracking_url=p['tracking_url'],dispatch_at=now,estimated_delivery_date=p['estimated_delivery_date'])
   elif action=='in_transit':x['shipment']['status']='in_transit';x.update(delivery_status='in_transit',allowed_actions=['delivered'])
   elif action=='delivered':x['shipment'].update(status='delivered',delivered_at=now);x.update(status='delivered',delivery_status='delivered',allowed_actions=[])
   else:raise AssertionError(action)
   x['version']+=1;x['audit'].append(dict(action=action,actor_id=uid,version=x['version'],from_order=old,to_order=x['status'],from_delivery=od,to_delivery=x['delivery_status'],note=p.get('note'),before_tracking=before,after_tracking=x['shipment'],created_at=now))
   x['history'].append(dict(status=x['status'],**{'from':old},note=None,created_at=now));data=dict(version=x['version'],status=x['status'],delivery_status=x['delivery_status']);seen[keyid]=(body,data)
   if state['lose']:state['lose']=False;route.abort();return
 elif key=='collect_cod':
  x=next(v for v in rows if v['number']==body['p_number']);assert x['status']=='delivered' and x['method']=='cod'
  x['payments'][0]['status']='collected';x['payment_status']='paid';data=dict(status='collected',order_number=x['number'])
 else:raise AssertionError((req.method,key))
 route.fulfill(status=code,json=data,headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'})
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
  ctx=browser.new_context(viewport={'width':1440,'height':900})
  ctx.add_init_script("if(!localStorage.getItem('store-admin-session'))localStorage.setItem('store-admin-session',"+json.dumps(json.dumps(session))+");")
  page=ctx.new_page();page.route('https://orders.invalid/**',respond);page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda dialog:dialog.accept());page.set_default_timeout(12000)
  page.goto(origin+'/admin/orders');page.get_by_role('heading',name='Orders',exact=True).wait_for()
  page.get_by_role('button',name='Total orders 25').wait_for();expect(page.locator('.orders-table tbody tr')).to_have_count(20)
  page.get_by_role('button',name='Next',exact=True).click();expect(page.locator('.orders-table tbody tr')).to_have_count(5)
  page.get_by_role('button',name='Previous',exact=True).click();expect(page.locator('.orders-table tbody tr')).to_have_count(20)
  page.get_by_label('Search orders').fill('Fixture customer 00');page.get_by_label('Payment method').select_option('cod');page.get_by_label('Order status').select_option('confirmed');page.get_by_role('button',name='Apply filters').click();expect(page.locator('.orders-table tbody tr')).to_have_count(1)
  page.get_by_role('link',name='ORD-LOCAL-00').click();page.get_by_role('heading',name='Items ordered').wait_for()
  expect(page.get_by_text('Purchased fixture saree')).to_be_visible();expect(page.get_by_text('Fixture street')).to_be_visible()
  page.get_by_label('Action',exact=True).select_option('process');state['lose']=True;page.get_by_role('button',name='Save action').click();page.get_by_role('alert').wait_for()
  page.get_by_role('button',name='Save action').click();page.get_by_label('Action',exact=True).locator('option[value=pack]').wait_for(state='attached');assert requests[0]['p_operation']==requests[1]['p_operation']
  page.get_by_label('Action',exact=True).select_option('pack');page.get_by_role('button',name='Save action').click();page.get_by_label('Action',exact=True).locator('option[value=dispatch]').wait_for(state='attached')
  page.get_by_label('Action',exact=True).select_option('dispatch')
  page.get_by_label('Courier / delivery partner').fill('Fixture Courier');page.get_by_label('AWB / tracking number').fill('LOCAL-123')
  before_invalid=len(requests)
  for invalid in ('http://courier.example.test','https:example.test','https:///courier.example.test','https://courier.example.test:65536','https://courier.example.test:0','https://999.999.999.999'):
   page.get_by_label('Tracking URL (optional)').fill(invalid);page.get_by_role('button',name='Save action').click();page.get_by_text('Enter a valid HTTPS tracking URL',exact=False).wait_for()
  assert len(requests)==before_invalid
  page.get_by_label('Tracking URL (optional)').fill('https://courier.example.test/track');page.get_by_role('button',name='Save action').click()
  page.get_by_role('link',name='Open tracking').wait_for();expect(page.get_by_role('link',name='Open tracking')).to_have_attribute('href','https://courier.example.test/track')
  page.get_by_label('Action',exact=True).select_option('in_transit');page.get_by_role('button',name='Save action').click();page.get_by_label('Action',exact=True).locator('option[value=delivered]').wait_for(state='attached')
  page.get_by_label('Action',exact=True).select_option('delivered');page.get_by_role('button',name='Save action').click()
  page.get_by_role('button',name='Record COD collection').wait_for();assert rows[0]['payment_status']=='pending'
  page.get_by_role('button',name='Record COD collection').click();expect(page.get_by_role('button',name='Record COD collection')).to_have_count(0);assert rows[0]['payment_status']=='paid'
  for w in (320,390,768,1024,1440):
   page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  page.get_by_role('link',name='All orders').click();page.get_by_role('heading',name='Orders',exact=True).wait_for()
  for w in (320,390,768,1024,1440):
   page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  state['missing']=True;page.reload();page.get_by_text('Order management backend is not deployed yet',exact=False).first.wait_for();assert page.locator('.orders-table tbody tr').count()==0
  assert not errors,errors;print('PASS simulated staff orders: real-shaped metrics, search/filters, pagination, detail/snapshot, lost response same operation key, pack/dispatch + invalid URL, transit/delivery, existing COD RPC, 5 responsive widths, undeployed fail-closed.')
  browser.close()
finally:server.terminate();server.wait()
