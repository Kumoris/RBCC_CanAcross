import type { DiningListing } from './dining'

// Public restaurant-type evidence checked 2026-12-18. A source applies only to the
// named branch. It does not certify the kitchen, its suppliers or any menu item.
type Source = DiningListing['sources'][number]

function source(zh: string, en: string, url: string): Source {
  return { zh, en, url }
}
const amap = (poi: string) => source('高德地图 · 清真菜馆', 'Amap · Halal restaurant', 'https://www.amap.com/place/' + poi)
const amapList = (location: string, audience: string) => source('高德清真餐厅榜', 'Amap · Halal dining',
  encodeURI('https://ranks.amap.com/ranking/清真餐厅/' + location + '/' + audience))
const ifind = (slug: string) => source('iFindChina 清真名录', 'iFindChina · Halal dining',
  'https://ifindchina.com/listing/' + slug + '/')
const adapt = (slug: string) => source('Adapt to China 清真名录', 'Adapt to China · Halal dining',
  'https://adapttochina.com/halal-food/restaurants/' + slug + '/')
const qingzhen = (path: string) => source('清真网', 'Qingzhen.com', 'https://www.qingzhen.com/' + path)
const eastStation = amapList('广州东站', '白领')
const openRice = source('开饭喇 · 清真食品', 'OpenRice · Halal food',
  encodeURI('https://www.openrice.com/zh-cn/guangzhou/restaurants/dish/清真食品'))
const halalNavi = source('Halal Navi 广州指南', 'Halal Navi · Guangzhou',
  'https://www.halal-navi.com/blog/en/halal-food-guangzhou-muslim-travel-guide-2026/')
const yantang = encodeURI('https://www.halal-navi.com/restaurant/salande-xinjiang-halal-food-yantang-branch-萨兰德-新疆清真美食-燕塘店/e6l9jgeu41lw0qd4')

// Match existing catalog IDs, names and street addresses together. Keep the
// original dish links on these records, including any conflicting dishes.
// Short English display names use the brand and branch rather than literal
// translations of brand names. The shared catalog retains its original names.
type Branch = [id: string, namePart: string, nameEn: string, addressPart: string, first: Source, ...additional: Source[]]
export const halalBranches: Branch[] = [
  ['GZ_00098', '撒尔塔', 'Saerta Dongxiang Lamb', '宝汉直街103号', amap('B0FFFZCZ9C')],
  ['GZ_00235', '回民饭店', 'Huimin Restaurant', '中山六路325', amap('B00140BKR1'), halalNavi],
  ['GZ_00239', '铂斯', 'Bosphorus Turkish Restaurant · Xiaobei', '环市中路304号肇庆大厦', adapt('bosphorus-turkish-restaurant'), halalNavi],
  ['GZ_00321', '中国兰州拉面', 'Lanzhou Noodles · Dunhe', '敦和路愉景南苑1007号', amap('B00141S0X4')],
  ['GZ_00384', '中国兰州牛肉拉面', 'Lanzhou Beef Noodles · Renmin North Road', '人民北路677号', ifind('chinese-lanzhou-beef-ramen-renmin-north-road')],
  ['GZ_00446', '京穆兰', 'Jingmulan Beef Noodles · Xingsheng Road', '兴盛路17-101', adapt('jingmulan-lanzhou-beef-noodles-xingsheng-road')],
  ['GZ_00719', '凯维萨尔', 'Kevisar Restaurant', '宝汉直街26号', ifind('kevisar-restaurant')],
  ['GZ_00790', '巴巴尔罕', 'Babarhan Xinjiang Restaurant · Zhongshan Avenue', '中山大道毓南路D108号', amap('B0KA7M2M28')],
  ['GZ_00847', '新疆大巴扎', 'Xinjiang Grand Bazaar', '宝汉直街与南约直街交叉口北40米', ifind('xinjiang-grand-bazaar-food')],
  ['GZ_00890', '新粤新疆菜', 'Xinyue Xinjiang Restaurant · Kaisa Plaza', '体育西路191号佳兆业广场', amap('B0FFGHZ9PX'), halalNavi],
  ['GZ_00937', '东羊客', 'Dongyangke Lamb Restaurant · Tianhe Park', '黄埔大道中与棠石路交叉口', adapt('dongyangke-tianhe-park-branch'),
    source('携程 · 天河公园店', 'Trip.com · Tianhe Park', 'https://you.ctrip.com/food/guangzhou152/118717990.html')],
  ['GZ_00944', '西域伙伴', 'Xiyu Huoban Beef Noodles · Lisheng Plaza', '花地大道66号荔胜广场5楼09铺', qingzhen('guangzhou/liwan/meishi-1.html'),
    source('携程 · 荔胜店', 'Trip.com · Lisheng', 'https://us.trip.com/restaurant/china/guangzhou/detail/restaurant-129515726/')],
  ['GZ_00948', '高原姑娘', 'Gaoyuan Guniang Beef Noodles · Yuncheng West Road', '云城西路890号凯德广场云尚',
    source('Adapt to China · 广州', 'Adapt to China · Guangzhou', 'https://adapttochina.com/cities/guangzhou/')],
  ['GZ_00992', '清真正宗兰州拉面', 'Lanzhou Noodles · Guangzhou Railway Station', '环市西路110号', ifind('halal-authentic-lanzhou-noodles-railway-station')],
  ['GZ_01039', '疆穆澜', 'Jiangmulan Xinjiang Restaurant', '站前路92号', ifind('jiangmulan-xinjiang-cuisine-halal-food')],
  ['GZ_01113', '老山东羊汤', 'Old Shandong Lamb Soup', '宝汉直街111号', ifind('old-shandong-lamb-soup')],
  ['GZ_01124', '老马家', 'Lao Majia Beef Noodles · Wushan Road', '粤汉路9号自编之2', eastStation],
  ['GZ_01154', '莎车清真美食', 'Yarkand Halal Food', '光塔路43号', ifind('yarkand-halal-food'),
    source('携程门店资料', 'Trip.com listing', 'https://gs.ctrip.com/html5/you/foods/fooddetail/152/62571038.html')],
  ['GZ_01161', '萨兰德', 'Salander · Yantang', '粤垦路557号', source('Halal Navi · 燕塘店', 'Halal Navi · Yantang', yantang)],
  ['GZ_01164', '萨兰德', 'Salander · Shuiyin Road', '水荫路117号', openRice],
  ['GZ_01166', '萨兰德', 'Salander · Chimelong', '艺集街1号', qingzhen('9431.html')],
  ['GZ_01167', '萨兰德', 'Salander · Baohan Street', '宝汉直街115号', ifind('salander-xinjiang-cuisine-baohan-street')],
  ['GZ_01252', '西域胡杨', 'Xiyu Huyang · Yunhui Tiandi', '科学大道193号云汇天地', amap('B0FFH9LKG8')],
  // The nearby restaurants section lists the branch by name and unit 301.
  ['GZ_01253', '西域胡杨', 'Xiyu Huyang · Xinda Jinmao', '广州大道北980号301房', source('Halal Navi · 附近餐厅', 'Halal Navi · Nearby', yantang)],
  ['GZ_01325', '青海穆斯林', 'Qinghai Muslim Restaurant · Sanyuanli Avenue', '三元里大道71号', amap('B0G2M1YZQ2')],
  ['GZ_01351', '马小火', 'Ma Xiaohuo Beef Noodles · Xingsheng Road', '兴盛路11-17号G10铺', eastStation],
  ['GZ_01354', '马小火', 'Ma Xiaohuo Beef Noodles · Tianhe North Road', '光华大厦', source('开饭喇 · 光华大厦', 'OpenRice · Guanghua',
    encodeURI('https://tw.openrice.com/zh-cn/guangzhou/r-马小火清真西北味-广州东站-粉-面-米线-r7787930'))],
  ['GZ_01355', '马小火', 'Ma Xiaohuo Beef Noodles · Yaoyicheng', '天河北路719号曜一城', eastStation],
  ['GZ_02095', '安塔利亚', 'Antalya Garden Turkish Restaurant · Liede', '猎德大道二号西浦大街第12栋29A-30A',
    source('餐厅官网 · 清真餐饮', 'Restaurant · Halal dining',
      'https://antalya-china.com/2025/04/01/discover-halal-turkish-food-in-guangzhou-at-antalya-garden-restaurant/'),
    source('官网地址', 'Branch address', 'https://antalya-china.com/contact-us/')],
]

// Branches outside the current Guangzhou catalog. The stable keys are local
// to Taste of Home. No menus, recipes, ratings, hours or coordinates are inferred.
type Addition = [key: string, nameZh: string, nameEn: string, district: string, address: string, first: Source, ...additional: Source[]]
export const halalAdditions: Addition[] = [
  ['SALANDER_TERMINAL', '萨兰德·新疆清真美食（天河客运站店）', 'Salander · Tianhe Coach Terminal',
    'Tianhe', '天河区元岗横路16号天汇LOFT创意园1层', eastStation, openRice],
  ['HUYANG_DAGUAN', '西域胡杨·新疆菜·清真（大观中路店）', 'Xiyu Huyang · Daguan Middle Road',
    'Tianhe', '天河区大观中路385号得利达广场裙楼三楼', eastStation],
  ['YUANGANG', '清真兰州手工拉面（元岗横路）', 'Lanzhou Hand-Pulled Noodles · Yuangang',
    'Tianhe', '天河区元岗横路18号万汇·金科谷', amap('B0M2HOB0SY')],
  ['SILK_ROAD', '丝路宴·西域乐章新疆美食（新疆大厦店）', 'Silk Road Banquet · Xinjiang Building',
    'Tianhe', '天河区天河北路76号新疆大厦2、3楼', amap('B0M63U9ANE')],
  ['ALMARAH', 'ALMARAH 阿尔马拉阿拉伯餐厅', 'Almarah Arabian Restaurant',
    'Yuexiu', '越秀区广州大道中293号外商新天地3层', amap('B0L2RZMBUS')],
  ['SHAMO', '新疆正宗沙漠玉石烤羊肉（人民北路店）', 'Shamo Yushi Lamb Grill · Renmin North Road',
    'Yuexiu', '越秀区人民北路829-831号首层06房', amap('B0J6KA7AK2')],
  ['MEILI', '梅里马帮菜馆（越秀店）', 'Meili Mabang · Yuexiu',
    'Yuexiu', '越秀区东华西路141号', amap('B0J0AX93IZ')],
  ['BARAKAH', '阿尔巴雅卡清真西餐厅', 'Al Barakah Restaurant',
    'Yuexiu', '越秀区三元里大道411号1层自编102铺', adapt('al-barakah-restaurant')],
  ['SALANDER_XIHUA', '萨兰德·新疆清真美食（西华路店）', 'Salander · Xihua Road',
    'Yuexiu', '越秀区西华路523号', ifind('salander-xinjiang-halal-food-xihua-road'), openRice],
  ['HONGHUI', '清真弘汇西餐厅', 'Honghui Western Restaurant',
    'Yuexiu', '越秀区环市中路301-303号怡东大厦2层', ifind('halal-honghui-western-restaurant')],
  ['MAXIAOER', '清真马小二手工牛肉面（海印缤缤广场店）', 'Ma Xiaoer Beef Noodles · Haiyin Binbin Plaza',
    'Yuexiu', '越秀区起义路1号海印缤缤广场1层', ifind('halal-ma-xiaoer-handmade-beef-noodles-haiyin-binbin-plaza')],
  ['AFANTI_DADE', '新疆阿凡提新鲜羊肉串（大德路）', 'Afanti Lamb Skewers · Dade Road',
    'Yuexiu', '越秀区大德路233号', ifind('xinjiang-afanti-fresh-mutton-skewers')],
  ['BAGHDAD', '巴格达餐厅（荣建大厦店）', 'Baghdad Restaurant · Rongjian Building',
    'Yuexiu', '越秀区建设六马路29号荣建大厦401铺', ifind('baghdad-restaurant-rongjian-building')],
  ['SULTAN', '苏坦土耳其餐厅（白云宾馆店）', 'Sultan Turkish Restaurant · Baiyun Hotel',
    'Yuexiu', '越秀区环市东路367号白云宾馆后座', adapt('sultan-restaurant-guangzhou'),
    source('携程 · 白云宾馆店', 'Trip.com · Baiyun Hotel', 'https://tw.trip.com/restaurant/china/guangzhou/detail/sultan-restaurant-guangzhou-11474889/')],
  ['XIXINGJIA', '西行家新疆鲜牛转转火锅·清真餐厅（小北店）', 'Xixingjia Beef Hotpot · Xiaobei',
    'Yuexiu', '越秀区小北路260号新华大厦1楼', qingzhen('37817.html'), adapt('xixingjia-halal-beef-hotpot-xiaobei')],
  ['MAXIAOHUO_HUANSHI', '马小火清真原汤牛肉拉面（环市东路店）', 'Ma Xiaohuo Beef Noodles · Huanshi East Road',
    'Yuexiu', '越秀区环市东路418号环东广场首层113号铺', qingzhen('guangzhou/yuexiu/3.html'),
    source('开饭喇 · 环市东路', 'OpenRice · Huanshi East Road',
      encodeURI('https://tw.openrice.com/zh-cn/guangzhou/r-马小火清真原汤牛肉拉面-黄花岗-粉-面-米线-r7738265'))],
  ['MUYANGKE', '穆羊客·清真火锅·烤肉一体（小北店）', 'Muyangke Hotpot & Grill · Xiaobei',
    'Yuexiu', '越秀区下塘西路6号', qingzhen('55880.html')],
  ['YAOBAI', '清真·肴摆先生·窑炉烤鱼（小北店）', 'Yaobai Grilled Fish · Xiaobei',
    'Yuexiu', '越秀区宝汉直街89号一楼', qingzhen('55796.html')],
  ['YIBOER', '伊泊尔·新疆沙湾大盘鸡·清真（小北店）', 'Yiboer Shawan Chicken · Xiaobei',
    'Yuexiu', '越秀区下塘西路38号', qingzhen('55309.html')],
  ['YIMAIER', '清真伊麦迩兰州牛肉面（中大店）', 'Yimaier Lanzhou Beef Noodles · Sun Yat-sen University',
    'Haizhu', '海珠区新港西路83号', amapList('广州塔', '家庭')],
  ['XIBEI_PAZHOU', '西北印象手工牛肉面（国美智慧城）', 'Xibei Impression Beef Noodles · Pazhou',
    'Haizhu', '海珠区美居北街77号国美智慧城2层206-208号铺', openRice],
  ['NANTIAN', '兰州牛肉面（南田路店）', 'Lanzhou Beef Noodles · Nantian Road',
    'Haizhu', '海珠区南田路796号', amap('B0FFF5UQUD')],
  ['SIJITIANDI', '中国兰州拉面（四季天地店）', 'Lanzhou Noodles · Siji Tiandi',
    'Haizhu', '海珠区赤岗北路118号四季天地北座1层128-7', amap('B00140L77J')],
  ['OTANTIK', '欧坦餐厅·清真（荔湾店）', 'Otantik · Liwan',
    'Liwan', '荔湾区西湾路149号越秀财富公馆B2栋一楼119-120号、二楼206-207号', source('高德地图 · 门店资料', 'Amap · Branch listing', 'https://www.amap.com/place/B0J31LLW0T'),
    adapt('otantik-liwan-branch')],
  ['SMOKEHOUSE', '迈蒂纳 SmokeHouse', 'Maidina Smoke House',
    'Liwan', '荔湾区西湾路152号财富大厦南门103-104号铺', amap('B0MUV9WX98')],
  ['QINGHAI', '青海拉面（清真店）', 'Qinghai Noodles · Lianxing Road',
    'Liwan', '荔湾区联兴路6号', qingzhen('81946.html')],
  ['MASHAOHUO', '马少伙清真兰州拉面（创智园店）', 'Ma Shaohuo Lanzhou Noodles · Chuangzhi Park',
    'Panyu', '番禺区青蓝街28号创智园', qingzhen('50079.html')],
  ['XIHUAN', '兰州正宗牛肉拉面（西环路店）', 'Lanzhou Beef Noodles · Xihuan Road',
    'Panyu', '番禺区捷进西路9号', amap('B00141P3K8')],
  ['HUALONG', '中国化隆牛肉拉面（长隆北门华美国际店）', 'Hualong Beef Noodles · Chimelong North Gate',
    'Panyu', '番禺区南大路工业四路52号华美国际8栋120号', amap('B0FFH6WBUT')],
  ['DIANWEI', '清真滇味回香（富多来花园二区店）', 'Dianwei Huixiang · Fuduolai Garden',
    'Baiyun', '白云区上步二街35号105', qingzhen('37752.html')],
  ['DONGCHONG', '清真中国兰州拉面（东涌天汇百汇店）', 'Lanzhou Noodles · Dongchong',
    'Nansha', '南沙区东涌镇东发二区3号楼26号', qingzhen('70414.html')],
  ['SHANGPIN', '清真兰州牛肉面（尚品一街店）', 'Lanzhou Beef Noodles · Shangpin First Street',
    'Nansha', '南沙区进港大道敏捷尚品国际129号', qingzhen('64505.html')],
  ['JIANGPU', '新疆兄弟烤羊肉（河东北路）', 'Xinjiang Brothers Lamb Grill · Hedong North Road',
    'Conghua', '从化区江埔街河东北路138号之四之五', amap('B0JUGMXTHU')],
  ['FENGSHEN', '清真兰州拉面（风神店）', 'Lanzhou Noodles · Fengshen Road',
    'Huadu', '花都区风神大道10号104', qingzhen('guangzhou/huadu/')],
  ['LINHE', '兰州手工牛肉面·清真（临河南路）', 'Hand-Pulled Beef Noodles · Linhe South Road',
    'Huadu', '花都区临河南路5号冠邦国际1楼', qingzhen('guangzhou/huadu/')],
  ['XINTANG', '清真兰州拉面（新塘大道中店）', 'Lanzhou Noodles · Xintang Avenue Central',
    'Zengcheng', '增城区新塘大道中32号', qingzhen('guangzhou/zengcheng/')],
  ['XINSHA', '清真中国兰州拉面（新沙大道北店）', 'Lanzhou Noodles · Xinsha Avenue North',
    'Zengcheng', '增城区新塘镇新沙大道北21号', qingzhen('guangzhou/zengcheng/')],
]
