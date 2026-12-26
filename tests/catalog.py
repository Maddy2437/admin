"""Browser acceptance against a simulated backend only. Never contacts live Supabase."""
from playwright.sync_api import sync_playwright
import os, json, base64, time, subprocess, uuid
from urllib.parse import urlparse, parse_qs
port=5174
origin=f'http://localhost:{port}'
env=dict(os.environ,VITE_SUPABASE_URL='https://auth.invalid',VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_mock')
server=subprocess.Popen(['node_modules/.bin/vite','--port',str(port),'--strictPort'],env=env)
uid='11111111-1111-4111-8111-111111111111'
user=dict(id=uid,email='staff@example.invalid',app_metadata={},user_metadata={},aud='authenticated',role='authenticated',created_at='2026-01-01T00:00:00Z')
now='2026-12-26T00:00:00Z'
rows={k:[] for k in ['categories','products','product_variants','inventory','product_images','inventory_movements']}
objects={}
calls=[]
operations=set()
def enc(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
def session():
 token=enc({'alg':'HS256'})+'.'+enc({'sub':uid,'exp':int(time.time())+3600,'aal':'aal2'})+'.AAAA'
 return dict(access_token=token,refresh_token='mock',token_type='bearer',expires_in=3600,user=user)
def ident():return str(uuid.uuid4())
def respond(route):
 req=route.request;url=urlparse(req.url);path=url.path;query=parse_qs(url.query);key=path.split('/')[-1]
 status=200;data=None;headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, PUT, OPTIONS','Access-Control-Expose-Headers':'Content-Range'}
 calls.append((req.method,path))
 if req.method=='OPTIONS':data={}
 elif key=='token':data=session()
 elif key=='logout':data={}
 elif key=='admin_access':data=True
 elif key=='store_overview':data=[dict(products_total=len(rows['products']),published_products=0,active_categories=0,active_variants=0,low_stock_variants=0,available_units=0,total_orders=0,pending_orders=0,gross_collected_paise='0',refunded_paise='0')]
 elif key=='adjust_stock':
  payload=req.post_data_json
  stock=next(x for x in rows['inventory'] if x['variant_id']==payload['v'])
  if payload['note']=='server rejection':status=400;data={'code':'P0001','message':'Adjustment rejected by server'}
  elif payload['operation'] not in operations:
   operations.add(payload['operation']);stock['on_hand']+=payload['delta']
   rows['inventory_movements'].append(dict(id=ident(),variant_id=payload['v'],actor_id=uid,delta_on_hand=payload['delta'],delta_reserved=0,reason=payload['note'],operation_key=payload['operation'],order_id=None,created_at=now))
 elif '/storage/v1/object/sign/' in path:
  data={'signedURL':'/object/sign/mock-image?token=mock'}
 elif '/storage/v1/object/product-images/' in path and req.method=='POST':
  objects[path.split('/product-images/',1)[1]]=req.post_data_buffer;data={'Key':path,'Id':ident()}
 elif '/storage/v1/object/list/product-images' in path:
  data=[]
 elif path=='/storage/v1/object/product-images' and req.method=='DELETE':
  data=[dict(name=p) for p in req.post_data_json['prefixes'] if objects.pop(p,None) is not None]
 elif '/storage/v1/object/sign/mock-image' in path:
  data={}
 elif key in rows:
  selected=rows[key]
  for col,vals in query.items():
   if vals[0].startswith('eq.'): selected=[x for x in selected if str(x.get(col))==vals[0][3:]]
  if req.method=='POST':
   payload=req.post_data_json
   row=dict(id=ident(),created_at=now,updated_at=now,**payload)
   if key=='products':row.setdefault('published_at',None)
   if key=='product_variants':
    row.setdefault('active',True);rows['inventory'].append(dict(id=ident(),variant_id=row['id'],on_hand=0,reserved=0,low_stock_threshold=5,created_at=now,updated_at=now))
   rows[key].append(row);selected=[row]
  elif req.method=='PATCH':
   payload=req.post_data_json
   if key=='products' and payload.get('status')=='published' and not rows['product_images']:
    status=400;data={'code':'P0001','message':'Upload at least one product image before publishing'}
   else:
    for row in selected:row.update(payload)
  elif req.method=='DELETE':
   for row in selected:rows[key].remove(row)
  if data is None:
   selected=[dict(row) for row in selected]
   if key=='product_variants':
    for row in selected:row['inventory']=next((s for s in rows['inventory'] if s['variant_id']==row['id']),None)
   if key=='inventory':
    for row in selected:
     v=next(v for v in rows['product_variants'] if v['id']==row['variant_id'])
     row['product_variants']=dict(v,products=next(p for p in rows['products'] if p['id']==v['product_id']))
   headers['Content-Range']=f'0-{max(0,len(selected)-1)}/{len(selected)}'
   data=selected[0] if 'vnd.pgrst.object' in req.headers.get('accept','') and selected else selected
 else:route.abort();return
 route.fulfill(status=status,json=data,headers=headers)
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
  page=browser.new_page(viewport={'width':1280,'height':900})
  page.set_default_timeout(10000)
  page.route('https://auth.invalid/**',respond)
  page.goto(origin+'/admin/products');page.wait_for_url(origin+'/login')
  page.locator('[name=email]').fill(user['email']);page.locator('[name=password]').fill('mock-password');page.get_by_role('button',name='Sign in').click()
  page.get_by_role('heading',name='Store overview').wait_for()
  page.get_by_text('Gross collected',exact=True).wait_for()
  page.get_by_role('link',name='Categories',exact=True).click()
  page.locator('[name=name]').fill('Tops');page.locator('[name=slug]').fill('bad slug')
  page.get_by_role('button',name='Create category').click();page.get_by_role('alert').get_by_text('Use lowercase letters',exact=False).wait_for()
  page.locator('[name=slug]').fill('tops');page.get_by_role('button',name='Create category').click();page.get_by_text('Category created.',exact=True).wait_for()
  page.get_by_role('button',name='Edit',exact=True).click();page.locator('[name=name]').fill('Shirts');page.get_by_role('button',name='Save category').click();page.get_by_text('Category updated.',exact=True).wait_for()
  page.get_by_role('link',name='Products',exact=True).click();page.get_by_role('link',name='Add product').click()
  page.locator('[name=name]').fill('Cotton shirt');page.locator('[name=slug]').fill('cotton-shirt');page.locator('[name=category_id]').select_option(rows['categories'][0]['id']);page.locator('[name=description]').fill('Cotton shirt description')
  page.get_by_role('button',name='Create draft').click();page.get_by_role('heading',name='Cotton shirt',exact=True).wait_for()
  page.get_by_role('button',name='Publish',exact=True).click();page.get_by_text('Upload at least one product image before publishing',exact=True).wait_for()
  page.locator('[name=sku]').fill('SHIRT-M-BLUE');page.locator('[name=size]').fill('M');page.locator('[name=color]').fill('Blue');page.locator('[name=price]').fill('999.00');page.locator('[name=sale]').fill('1000')
  page.get_by_role('button',name='Add variant').click();page.get_by_text('Sale price cannot exceed',exact=False).wait_for()
  page.locator('[name=sale]').fill('899.50');page.get_by_role('button',name='Add variant').click();page.get_by_text('Variant saved.',exact=True).wait_for()
  assert rows['product_variants'][0]['sale_price_paise']==89950
  # Generate a real small image via canvas in this isolated browser.
  png=page.evaluate("()=>{const c=document.createElement('canvas');c.width=16;c.height=16;c.getContext('2d').fillRect(0,0,16,16);return c.toDataURL('image/png').split(',')[1]}")
  page.locator('[name=file]').set_input_files({'name':'test.png','mimeType':'image/png','buffer':base64.b64decode(png)})
  page.locator('form').filter(has=page.get_by_role('button',name='Upload image')).locator('[name=alt]').fill('Front view')
  page.get_by_role('button',name='Upload image').click();page.get_by_text('Image uploaded.',exact=True).wait_for()
  assert len(objects)==1 and len(rows['product_images'])==1
  page.get_by_role('button',name='Publish',exact=True).click();page.get_by_text('Product published.',exact=True).wait_for()
  page.get_by_role('button',name='Unpublish',exact=True).click();page.get_by_text('Product unpublished.',exact=True).wait_for()
  page.get_by_role('link',name='Inventory',exact=True).click();page.get_by_role('button',name='Manage stock').click()
  page.locator('[name=delta]').fill('-1');page.locator('[name=reason]').fill('Correction');page.get_by_role('button',name='Record adjustment').click();page.get_by_text('Stock change must be nonzero',exact=False).wait_for()
  page.locator('[name=delta]').fill('10');page.locator('[name=reason]').fill('server rejection');page.get_by_role('button',name='Record adjustment').click();page.get_by_text('Adjustment rejected by server',exact=True).wait_for()
  page.locator('[name=reason]').fill('Received stock');page.get_by_role('button',name='Record adjustment').click();page.get_by_text('Stock adjustment recorded.',exact=True).wait_for()
  assert rows['inventory'][0]['on_hand']==10 and len(rows['inventory_movements'])==1
  page.get_by_text('Received stock',exact=False).wait_for()
  page.locator('[name=threshold]').fill('3');page.get_by_role('button',name='Save threshold').click();page.get_by_text('Threshold saved.',exact=True).wait_for()
  page.set_viewport_size({'width':360,'height':800});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.get_by_role('button',name='Sign out').click();page.wait_for_url(origin+'/login')
  print('PASS simulated authorized browser workflows: overview, categories, draft, variant, image upload, publish/unpublish, stock, audit, threshold, validation, server errors, mobile, logout')
  browser.close()
finally:server.terminate();server.wait()
