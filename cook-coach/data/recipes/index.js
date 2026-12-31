// 内置菜谱清单：一道菜一个文件，按加入顺序排列（主页按此顺序显示）。
// 新增菜谱：复制 _template.js → <id>.js，在下面加一行 import 并放进 RECIPES，然后 `npm run data:check`。
// 检查脚本会核对目录里的每个菜谱文件都登记在这里，漏登记直接报错。
import tomatoEgg from './tomato-egg.js';
import seaweedEggSoup from './seaweed-egg-soup.js';
import stirGreens from './stir-greens.js';

export const RECIPES = [tomatoEgg, seaweedEggSoup, stirGreens];
