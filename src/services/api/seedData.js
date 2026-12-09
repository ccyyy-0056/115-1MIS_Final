// 示範用的餐廳與取餐地點。座標與店名為 Demo 用的近似資料，
// 正式資料由組員 B 實地核對後寫入 Supabase 的 restaurants / pickup_locations。
// 本檔與 supabase/migrations/20261210000100_campusbuy_v02_schema.sql 的種子資料保持一致。

export const NCCU_CENTER = [24.9874, 121.5755]

export const seedRestaurants = [
  { id: '11111111-0000-4000-8000-000000000001', name: '指南路雞肉飯', category: '便當／飯類', address: '指南路二段（示範）', description: '雞肉飯、滷排骨飯、燙青菜', lat: 24.98855, lng: 121.57395 },
  { id: '11111111-0000-4000-8000-000000000002', name: '政大自助餐', category: '自助餐', address: '指南路二段（示範）', description: '自選菜色，份量大', lat: 24.98878, lng: 121.57520 },
  { id: '11111111-0000-4000-8000-000000000003', name: '萬壽路牛肉麵', category: '麵食', address: '萬壽路（示範）', description: '紅燒牛肉麵、清燉牛肉麵', lat: 24.98920, lng: 121.57760 },
  { id: '11111111-0000-4000-8000-000000000004', name: '老街鍋燒意麵', category: '麵食', address: '指南路二段（示範）', description: '鍋燒意麵、烏龍麵', lat: 24.98832, lng: 121.57230 },
  { id: '11111111-0000-4000-8000-000000000005', name: '河堤早午餐', category: '早午餐', address: '環山一道（示範）', description: '蛋餅、漢堡、鐵板麵', lat: 24.98520, lng: 121.57360 },
  { id: '11111111-0000-4000-8000-000000000006', name: '道南咖哩屋', category: '咖哩／日式', address: '指南路三段（示範）', description: '豬排咖哩、雞腿咖哩', lat: 24.98650, lng: 121.57980 },
  { id: '11111111-0000-4000-8000-000000000007', name: '政大滷味', category: '小吃', address: '指南路二段（示範）', description: '自選滷味，可加麵', lat: 24.98905, lng: 121.57640 },
  { id: '11111111-0000-4000-8000-000000000008', name: '山下越式河粉', category: '異國料理', address: '萬興里（示範）', description: '牛肉河粉、法國麵包', lat: 24.99010, lng: 121.57450 },
]

export const seedPickupLocations = [
  { id: '22222222-0000-4000-8000-000000000001', name: '政大正門', description: '校門口警衛室旁', lat: 24.98668, lng: 121.57605, sort_order: 1 },
  { id: '22222222-0000-4000-8000-000000000002', name: '行政大樓前', description: '行政大樓一樓大門口', lat: 24.98640, lng: 121.57530, sort_order: 2 },
  { id: '22222222-0000-4000-8000-000000000003', name: '中正圖書館門口', description: '總圖正門階梯', lat: 24.98705, lng: 121.57470, sort_order: 3 },
  { id: '22222222-0000-4000-8000-000000000004', name: '綜合院館', description: '綜院北棟一樓', lat: 24.98790, lng: 121.57440, sort_order: 4 },
  { id: '22222222-0000-4000-8000-000000000005', name: '四維堂', description: '四維堂前廣場', lat: 24.98605, lng: 121.57430, sort_order: 5 },
]

export const defaultSettings = {
  initial_points: 5,
  join_cost_points: 1,
  max_orders_per_run: 5,
  max_items_per_order: 2,
  pickup_timeout_minutes: 60,
  verify_max_attempts: 5,
  verify_lock_minutes: 10,
}
