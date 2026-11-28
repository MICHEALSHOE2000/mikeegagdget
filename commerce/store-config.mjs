// Store configuration for the Store Assistant. Everything shop-specific lives here, so the same engine can run a
// phone shop, a fashion boutique or a furniture store: categories, the words that point to them, brands,
// conditions, colours and which variant attributes a category uses. A future multi-business version stores one of
// these per business in the database; for now Mikee Gadget Plug's lives in code.

export const GENERIC_CATEGORIES=[
 {id:'bags',name:'Bags',words:['bag','bags','handbag','handbags','purse','purses','backpack','tote']},
 {id:'shoes',name:'Shoes',words:['shoe','shoes','sneaker','sneakers','trainers','air force','jordan','sandal','sandals','slippers','heels','loafers','boots'],attributes:['size','color']},
 {id:'clothing',name:'Clothing',words:['shirt','shirts','t-shirt','tshirt','gown','gowns','dress','dresses','jeans','trouser','trousers','hoodie','jacket','agbada','kaftan','senator'],attributes:['size','color']},
 {id:'beauty',name:'Beauty',words:['cream','lotion','perfume','fragrance','serum','lipstick','makeup','soap','oil','wig','wigs','hair']},
 {id:'furniture',name:'Furniture',words:['chair','chairs','table','tables','sofa','sofas','bed','beds','wardrobe','shelf','desk']},
 {id:'other',name:'Other',words:[]},
];

export const MIKEE_CONFIG=Object.freeze({
 id:'mikee-gadget-plug',
 name:'Mikee Gadget Plug',
 currency:'NGN',
 // Order matters: the first category whose words appear in the product name wins.
 categories:[
  {id:'wifi-only',name:'WiFi Only iPhones',words:['wifi only','wi-fi only']},
  {id:'iphones',name:'iPhones',words:['iphone'],phone:true},
  {id:'ipads',name:'iPads',words:['ipad']},
  {id:'tablets',name:'Tablets',words:['galaxy tab','tab s','tab a','tablet']},
  {id:'watches',name:'Smartwatches',words:['watch','smartwatch']},
  {id:'airpods',name:'AirPods',words:['airpods']},
  {id:'audio',name:'Headphones and Headsets',words:['headphone','headphones','headset','earbuds','buds','earpiece']},
  {id:'speakers',name:'Speakers',words:['speaker','speakers','boombox','jbl flip','jbl charge','soundbar']},
  {id:'laptops',name:'Laptops',words:['laptop','laptops','macbook','hp','dell','lenovo','thinkpad','elitebook']},
  {id:'ps5',name:'PlayStation 5',words:['ps5','playstation']},
  {id:'accessories',name:'Accessories',words:['charger','case','cases','cable','keyboard','pencil','mouse','adapter','power bank','powerbank','screen guard','protector']},
  {id:'samsung',name:'Samsung',words:['samsung','galaxy'],phone:true},
  {id:'pixel',name:'Google Pixel',words:['pixel'],phone:true},
  {id:'phones',name:'Phones',words:['tecno','infinix','itel','xiaomi','redmi','oppo','vivo','nokia','phone','phones'],phone:true},
  ...GENERIC_CATEGORIES,
 ],
 brands:['Apple','Samsung','Google','Tecno','Infinix','Itel','Xiaomi','Redmi','Oppo','Vivo','Nokia','JBL','Sony','HP','Dell','Lenovo','Nike','Adidas','Puma','Gucci','Zara'],
 conditions:{brandnew:'Brand New',new:'Brand New',ukused:'UK Used',used:'UK Used',openbox:'Open Box',refurbished:'Refurbished',nigerianused:'Nigerian Used'},
 colors:['black','white','silver','gold','blue','red','green','pink','purple','brown','grey','gray','yellow','orange','tan','cream','beige','navy','maroon','burgundy','titanium','natural','lavender','teal'],
 // Prices are rounded after a percentage change: ₦1,000 is how Nigerian shops quote prices.
 roundTo:1000,
});

export const categoryById=(config,id)=>config.categories.find(c=>c.id===id)||null;
