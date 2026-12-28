import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 从同一套 SVG 输出独立纸片。保持 160 × 160 的坐标系，运行时无需解析 SVG。
export function treeLayers() {
  return [1, 2, 3, 4, 5].map(level => {
    const svg = readFileSync(resolve(__dirname, '../src/assets/art/tree_lv' + level + '.svg'), 'utf8');
    const head = svg.match(/^[\s\S]*?<g [^>]+>/)?.[0];
    if (!head) throw Error('缺少小树 SVG 根分组 Lv.' + level);
    const body = svg.slice(head.length, svg.lastIndexOf('</g>'));
    const [soil, plant, crown, decorations] = body.split(/<!-- (?:plant|crown|ornaments) -->/);
    if (!plant || (level > 1 && !crown) || (level > 3 && !decorations)) {
      throw Error('请检查小树分层标记 Lv.' + level);
    }
    function image(content: string, box = '0 0 160 160') {
      const source = head!.replace('0 0 160 160', box) + content + '</g></svg>';
      return 'data:image/svg+xml;base64,' + Buffer.from(source).toString('base64');
    }
    const ornaments = [];
    let ground = soil;
    for (const part of decorations?.trim().split(/(?=<g transform="translate)/) ?? []) {
      const pos = part.match(/translate\((\d+) (\d+)\)/);
      if (!pos) throw Error('花果缺少定位信息');
      const x = Number(pos[1]), y = Number(pos[2]);
      if (y > 110) ground += part; // 地上的果实不跟随树冠
      else ornaments.push({
        src: image(part, [x - 16, y - 16, 32, 32].join(' ')),
        left: (x - 16) / 1.6 + '%', top: (y - 16) / 1.6 + '%'
      });
    }
    return { soil: image(ground), plant: image(plant), crown: crown ? image(crown) : '', ornaments };
  });
}
