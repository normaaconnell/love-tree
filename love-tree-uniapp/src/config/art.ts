// 统一美术资产入口：所有插画 / 图标均为 SVG（内联为 data URI，H5 与小程序均不依赖外链）
import treeLv1 from '@/assets/art/tree_lv1.svg';
import treeLv2 from '@/assets/art/tree_lv2.svg';
import treeLv3 from '@/assets/art/tree_lv3.svg';
import treeLv4 from '@/assets/art/tree_lv4.svg';
import treeLv5 from '@/assets/art/tree_lv5.svg';
import hills from '@/assets/art/scene_hills.svg';
import sun from '@/assets/art/sky_sun.svg';
import moon from '@/assets/art/sky_moon.svg';
import cloud from '@/assets/art/sky_cloud.svg';
import nutrient from '@/assets/art/item_nutrient.svg';
import umbrella from '@/assets/art/item_umbrella.svg';
import peek from '@/assets/art/item_peek.svg';
import sakura from '@/assets/art/item_sakura.svg';
import fireworks from '@/assets/art/item_fireworks.svg';
import rewind from '@/assets/art/item_rewind.svg';
import topic from '@/assets/art/item_topic.svg';
import plate from '@/assets/art/item_plate.svg';
import uiWater from '@/assets/art/ui_water.svg';
import uiLeaf from '@/assets/art/ui_leaf.svg';
import uiGift from '@/assets/art/ui_gift.svg';
import uiLog from '@/assets/art/ui_log.svg';
import uiTree from '@/assets/art/ui_tree.svg';
import uiGreenhouse from '@/assets/art/ui_greenhouse.svg';
import uiBolt from '@/assets/art/ui_bolt.svg';
import uiShare from '@/assets/art/ui_share.svg';
import uiHeart from '@/assets/art/ui_heart.svg';
import uiPen from '@/assets/art/ui_pen.svg';
import uiMail from '@/assets/art/ui_mail.svg';
import evRain from '@/assets/art/ev_rain.svg';
import evBug from '@/assets/art/ev_bug.svg';

export const ART = {
  trees: [treeLv1, treeLv2, treeLv3, treeLv4, treeLv5],
  sky: { hills, sun, moon, cloud },
  items: { nutrient, umbrella, peek, sakura, fireworks, rewind, topic, plate } as Record<string, string>,
  ui: {
    water: uiWater,
    leaf: uiLeaf,
    gift: uiGift,
    log: uiLog,
    tree: uiTree,
    greenhouse: uiGreenhouse,
    bolt: uiBolt,
    share: uiShare,
    heart: uiHeart,
    pen: uiPen,
    mail: uiMail
  },
  events: { rainstorm: evRain, caterpillar: evBug, treehole: uiMail } as Record<string, string>
};

/** 按成长阶段取树插画（1-5） */
export function treeArt(level: number): string {
  const idx = Math.min(5, Math.max(1, Number(level) || 1)) - 1;
  return ART.trees[idx];
}

/** 按道具 id 取图标，未知道具回退为礼盒 */
export function itemArt(itemId: string): string {
  return ART.items[itemId] || ART.ui.gift;
}
