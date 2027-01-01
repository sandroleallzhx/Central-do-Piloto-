from playwright.sync_api import sync_playwright
from pathlib import Path
import glob,sys
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,geolocation={'latitude':-3.2,'longitude':-52.2,'accuracy':12},permissions=['geolocation'])
 page=c.new_page()
 errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
 page.goto('http://127.0.0.1:8765/index.html')
 page.locator('#file').set_input_files(sys.argv[1])
 page.wait_for_function("document.querySelector('#towerCount').textContent==='1.030'",timeout=90000)
 print('Importado:',page.locator('#featureCount').inner_text(),page.locator('#towerCount').inner_text(),page.locator('#layerCount').inner_text())
 assert page.locator('#featureCount').inner_text()=='7.498'
 page.locator('#navTowers').click();page.locator('#search').fill('6/1A');page.locator('#results button').first.click()
 assert page.locator('#detailName').inner_text()=='Torre 6/1A'
 page.locator('#towerStatus').select_option('completed');page.locator('#note').fill('Teste local');page.locator('#saveNote').click()
 page.wait_for_function("document.querySelector('#detailNotice').textContent.includes('salvo')")
 page.screenshot(path='mobile-teste.png')
 assert 'maps/dir/' in page.locator('#navigate').get_attribute('href')
 page.locator('#closeDetails').click();page.locator('#navLayers').click()
 print('Camadas:',page.locator('#layersList label').count());assert page.locator('#layersList label').count()==9
 page.locator('#layersList label').filter(has_text='Praças de Torre').locator('input').check()
 page.locator('[data-close=layersDialog]').click()
 page.reload();page.wait_for_function("document.querySelector('#towerCount').textContent==='1.030'",timeout=90000)
 assert page.locator('#doneCount').inner_text()=='1'
 page.locator('#navTowers').click();page.locator('#search').fill('6/1A');page.locator('#results button').first.click()
 assert page.locator('#note').input_value()=='Teste local'
 assert page.locator('#towerStatus').input_value()=='completed'
 page.locator('#closeDetails').click()
 page.locator('#mapGps').click();page.wait_for_function("document.querySelector('#gpsInfo').textContent.includes('GPS ativo')")
 page.locator('#navTowers').click();page.locator('#nearestBtn').click();assert page.locator('#distance').inner_text().startswith('Distância em linha reta')
 page.locator('#mapGps').click();page.locator('#closeDetails').click()
 page.locator('#navFiles').click();assert page.locator('#projectList button').count()==1
 with page.expect_download() as dl:page.locator('#exportRecords').click()
 assert dl.value.suggested_filename=='registros-torres.csv'
 page.locator('[data-close=projectsDialog]').click()
 assert not errors,errors
 print('PASSOU: importação real, 9 camadas, pesquisa 6/1A, status, observação, recarga, GPS simulado, torre próxima, link Maps e exportação CSV.')
 b.close()
