// 菜谱清单：data/recipes/ 下每道菜在这里登记一行。顺序 = 主页默认顺序（做过的菜会自动排到最前）。
// 新增：复制 _template.js → 写好 → 在下面加一行 import 并放进 RECIPES → npm run data:check。
// 分类注释只是给人看的，主页的分类筛选按每道菜自己的 tags。
import tomatoEgg from './tomato-egg.js'; // 番茄炒蛋
import seaweedEggSoup from './seaweed-egg-soup.js'; // 紫菜蛋花汤
import stirGreens from './stir-greens.js'; // 清炒时蔬

// ── 快手小炒 ──
import greenPepperPork from './green-pepper-pork.js'; // 青椒炒肉丝
import yuXiangPork from './yu-xiang-pork.js'; // 鱼香肉丝
import kungPaoChicken from './kung-pao-chicken.js'; // 宫保鸡丁
import twiceCookedPork from './twice-cooked-pork.js'; // 回锅肉
import cashewChicken from './cashew-chicken.js'; // 腰果鸡丁
import shrimpEgg from './shrimp-egg.js'; // 虾仁炒蛋
import garlicPrawns from './garlic-prawns.js'; // 蒜蓉虾
import sweetSourPork from './sweet-sour-pork.js'; // 糖醋里脊
import mapoTofu from './mapo-tofu.js'; // 麻婆豆腐
import blackPepperBeef from './black-pepper-beef.js'; // 黑椒牛柳

// ── 炖菜 / 大荤 ──
import braisedPork from './braised-pork.js'; // 红烧肉
import braisedRibs from './braised-ribs.js'; // 红烧排骨
import colaChickenWings from './cola-chicken-wings.js'; // 可乐鸡翅
import potatoBeefStew from './potato-beef-stew.js'; // 土豆炖牛腩
import steamedSeabass from './steamed-seabass.js'; // 清蒸鲈鱼
import beerDuck from './beer-duck.js'; // 啤酒鸭
import braisedChicken from './braised-chicken.js'; // 红烧鸡块
import braisedPrawns from './braised-prawns.js'; // 油焖大虾
import lionHeadMeatballs from './lion-head-meatballs.js'; // 红烧狮子头

// ── 素菜 ──
import garlicBroccoli from './garlic-broccoli.js'; // 蒜蓉西兰花
import oysterLettuce from './oyster-lettuce.js'; // 蚝油生菜
import hotSourPotato from './hot-sour-potato.js'; // 酸辣土豆丝
import threeFresh from './three-fresh.js'; // 地三鲜
import dryGreenBeans from './dry-green-beans.js'; // 干煸四季豆
import homeTofu from './home-tofu.js'; // 家常豆腐
import garlicEggplant from './garlic-eggplant.js'; // 蒜蓉茄子
import mushroomGreens from './mushroom-greens.js'; // 香菇青菜
import chiveEggs from './chive-eggs.js'; // 韭菜炒鸡蛋
import tomatoCauliflower from './tomato-cauliflower.js'; // 番茄烧花菜

// ── 汤 / 蒸 ──
import tomatoEggSoup from './tomato-egg-soup.js'; // 番茄鸡蛋汤
import wintermelonRibSoup from './wintermelon-rib-soup.js'; // 冬瓜排骨汤
import cornRibSoup from './corn-rib-soup.js'; // 玉米排骨汤
import crucianTofuSoup from './crucian-tofu-soup.js'; // 鲫鱼豆腐汤
import hotSourSoup from './hot-sour-soup.js'; // 酸辣汤
import steamedEgg from './steamed-egg.js'; // 蒸蛋羹
import milletPorridge from './millet-porridge.js'; // 小米粥
import chickenMushroomSoup from './chicken-mushroom-soup.js'; // 香菇鸡汤
import loofahEggSoup from './loofah-egg-soup.js'; // 丝瓜蛋汤

// ── 主食 / 早餐 / 凉菜 / 甜品 ──
import eggFriedRice from './egg-fried-rice.js'; // 蛋炒饭
import scallionNoodles from './scallion-noodles.js'; // 葱油拌面
import tomatoEggNoodles from './tomato-egg-noodles.js'; // 西红柿鸡蛋面
import boiledDumplings from './boiled-dumplings.js'; // 煮饺子
import friedEgg from './fried-egg.js'; // 煎荷包蛋
import bananaPancakes from './banana-pancakes.js'; // 香蕉松饼
import cucumberSalad from './cucumber-salad.js'; // 凉拌黄瓜
import tofuCenturyEgg from './tofu-century-egg.js'; // 皮蛋豆腐
import silverEarSoup from './silver-ear-soup.js'; // 银耳莲子羹

export const RECIPES = [
  tomatoEgg, seaweedEggSoup, stirGreens, greenPepperPork, yuXiangPork,
  kungPaoChicken, twiceCookedPork, cashewChicken, shrimpEgg, garlicPrawns,
  sweetSourPork, mapoTofu, blackPepperBeef, braisedPork, braisedRibs,
  colaChickenWings, potatoBeefStew, steamedSeabass, beerDuck, braisedChicken,
  braisedPrawns, lionHeadMeatballs, garlicBroccoli, oysterLettuce, hotSourPotato,
  threeFresh, dryGreenBeans, homeTofu, garlicEggplant, mushroomGreens,
  chiveEggs, tomatoCauliflower, tomatoEggSoup, wintermelonRibSoup, cornRibSoup,
  crucianTofuSoup, hotSourSoup, steamedEgg, milletPorridge, chickenMushroomSoup,
  loofahEggSoup, eggFriedRice, scallionNoodles, tomatoEggNoodles, boiledDumplings,
  friedEgg, bananaPancakes, cucumberSalad, tofuCenturyEgg, silverEarSoup,
];
