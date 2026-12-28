<template>
  <view class="garden" :class="['lv-' + shownLevel, { storm: rain, paused: !visible }]">
    <view class="ground-shadow" />
    <image class="layer" :src="art.soil" />
    <view class="layer plant">
      <view class="layer growth" :key="shownLevel">
        <view class="layer response" :class="{ bounce: reacting }">
          <image class="layer" :src="art.plant" />
          <view v-if="art.crown" class="layer crown">
            <image class="layer" :src="art.crown" />
            <view v-for="(bud,i) in art.ornaments" :key="i" class="bud"
              :style="{ left: bud.left, top: bud.top, animationDelay: (300 + i * 95) + 'ms' }">
              <image class="layer ornament" :src="bud.src" :style="{ animationDelay: -i * 0.63 + 's' }" />
            </view>
          </view>
        </view>
      </view>
    </view>

    <template v-if="!rain">
      <view v-if="theme === 'day'" class="butterfly">
        <view class="wing left-wing" /><view class="wing right-wing" />
      </view>
      <template v-else>
        <view v-for="light in lights" :key="light.left" class="firefly" :style="light" />
      </template>
    </template>

    <view v-for="fx in effects" :key="fx.id" class="layer" :class="'fx-' + fx.kind">
      <template v-if="fx.kind === 'water' || fx.kind === 'fertilize'">
        <image v-if="fx.kind === 'water'" class="can" :src="can" />
        <image v-else class="bag" :src="bag" />
        <view v-for="n in 10" :key="n" class="stream" :style="{ animationDelay: (310 + n * 62) + 'ms' }">
          <image v-if="fx.kind === 'water'" class="layer" :src="ART.ui.water" />
          <view v-else class="grain" />
        </view>
        <view class="ripple" /><view class="ripple second" />
      </template>
      <view v-for="bit in fx.bits" :key="bit.index" class="spoke" :style="{ transform: bit.angle }">
        <view class="particle" :style="{ animationDelay: bit.delay }">
          <image v-if="bit.icon" class="layer" :src="bit.icon" :style="{ transform: bit.turn }" />
          <view v-else class="spark" />
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue';
import { ART } from '../config/art';
import can from '../assets/art/watering_can.svg';
import bag from '../assets/art/feed_bag.svg';

declare const __TREE_LAYERS__: {
  plant: string; crown: string; soil: string;
  ornaments: { src: string; left: string; top: string }[];
}[];
const layers = __TREE_LAYERS__;
type Gesture = 'tap' | 'water' | 'fertilize';
const props = defineProps<{
  level: number; theme: string; rain: boolean; visible: boolean;
  cue: { id: number; kind: Gesture; crit: boolean } | null;
}>();
const shownLevel = ref(props.level);
const art = computed(() => layers[shownLevel.value - 1] || layers[0]);
const lights = [[9,50],[24,24],[48,8],[77,22],[83,57],[31,63],[15,76]].map(([x,y],i) => ({
  left: x + '%', top: y + '%', animationDelay: -i * 1.8 + 's', animationDuration: (5 + i % 3) + 's'
}));

type Kind = Gesture | 'upgrade' | 'combo';
function burst(kind: Kind, id: number) {
  const big = kind === 'upgrade' || kind === 'combo';
  const count = big ? 14 : 7;
  const bits = Array.from({ length: count }, (_, index) => {
    const angle = big ? index * 360 / count : (index - 3) * 19;
    const icon = kind === 'tap' || kind === 'combo' ? ART.ui.heart
      : kind === 'fertilize' ? ART.ui.leaf : kind === 'water' ? ART.ui.water : '';
    return {
      index, angle: 'rotate(' + angle + 'deg)', turn: 'rotate(' + (-angle + (index % 3 - 1) * 16) + 'deg)',
      icon: big && index % 2 ? '' : icon,
      delay: ((kind === 'water' || kind === 'fertilize' ? 680 : 0) + (index * 137) % 360) + 'ms'
    };
  });
  return { id, kind, bits };
}

const effects = ref<ReturnType<typeof burst>[]>([]);
const reacting = ref(false);
let serial = 0;
let growing: ReturnType<typeof setTimeout> | undefined;
let clearEffect: ReturnType<typeof setTimeout> | undefined;
let bounce: ReturnType<typeof setTimeout> | undefined;
function play(kind: Kind) {
  if (!props.visible) return;
  effects.value = [...effects.value.filter(e => e.kind !== kind).slice(-2), burst(kind, ++serial)];
  clearTimeout(clearEffect);
  clearEffect = setTimeout(() => { effects.value = []; }, 2300);
}
watch(() => props.cue, cue => {
  if (!cue || !props.visible) return;
  play(cue.kind);
  if (cue.crit) play('combo');
  clearTimeout(bounce);
  reacting.value = false;
  bounce = setTimeout(() => {
    reacting.value = true;
    bounce = setTimeout(() => { reacting.value = false; }, 750);
  }, cue.kind === 'tap' ? 16 : 650);
});
// 先让水滴或肥料落地，再切换到下一阶段。初次进入和切换树时不重复庆祝。
watch(() => props.level, (next, old) => {
  clearTimeout(growing);
  if (next <= old || !props.visible) {
    shownLevel.value = next;
    return;
  }
  growing = setTimeout(() => {
    shownLevel.value = next;
    play('upgrade');
  }, 740);
});
function reset() {
  clearTimeout(growing);
  shownLevel.value = props.level;
  clearTimeout(clearEffect);
  clearTimeout(bounce);
  effects.value = [];
  reacting.value = false;
}
watch(() => props.visible, visible => { if (!visible) reset(); });
onUnmounted(reset);
</script>

<style scoped>
.garden { position: relative; width: 520rpx; height: 520rpx; width: clamp(300rpx,33dvh,520rpx); height: clamp(300rpx,33dvh,520rpx); pointer-events: none; }
.layer { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
.ground-shadow { position: absolute; top: 82%; left: 8%; width: 84%; height: 8%; border-radius: 50%; background: rgba(74,49,30,.15); }
.plant,.growth,.response { transform-origin: 50% 72%; }
.plant { animation: breeze 5.6s ease-in-out infinite; }
.lv-1 .plant { transform-origin: 50% 77%; animation: dreaming 3.6s ease-in-out infinite; }
.storm .plant { animation: gust 1.65s ease-in-out infinite; }
.crown { transform-origin: 50% 59%; animation: rustle 3.7s ease-in-out infinite; }
.lv-2 .crown { transform-origin: 50% 51%; animation-duration: 2.8s; }
.growth { animation: sprout .85s both; }
.bounce { animation: happy .7s ease-out both; }
.bud { position: absolute; width: 20%; height: 20%; animation: unfold .5s both; }
.ornament { animation: bloom 4.8s ease-in-out infinite; }
.lv-5 .ornament { transform-origin: 50% 23%; animation: swing 3.5s ease-in-out infinite; }
@keyframes breeze { 0%,100% { transform: rotate(-2deg); } 50% { transform: rotate(2.7deg); } }
@keyframes gust { 0%,100% { transform: rotate(1deg); } 38% { transform: rotate(6deg); } 72% { transform: rotate(-2deg); } }
@keyframes dreaming { 0%,100% { transform: scale(1); } 50% { transform: scale(1.025,1.07) rotate(2deg); } }
@keyframes rustle { 0%,100% { transform: rotate(1.6deg); } 50% { transform: rotate(-1.8deg) scale(1.02,.99); } }
@keyframes sprout { 0% { transform: scale(.7,.25); opacity: 0; } 48% { transform: scale(.96,1.09); opacity: 1; } 73% { transform: scale(1.04,.96); } 100% { transform: scale(1); } }
@keyframes happy { 0%,100% { transform: none; } 19% { transform: scale(1.09,.88); } 46% { transform: scale(.97,1.11) rotate(-4deg); } 75% { transform: rotate(3deg); } }
@keyframes unfold { 0% { transform: scale(0) rotate(-50deg); } 72% { transform: scale(1.17); } 100% { transform: scale(1); } }
@keyframes bloom { 0%,100% { transform: rotate(-6deg); } 50% { transform: rotate(10deg) scale(1.08); } }
@keyframes swing { 0%,100% { transform: rotate(-9deg); } 50% { transform: rotate(8deg); } }

/* 日间纸蝴蝶，傍晚和夜间改为萤火。 */
.butterfly { position: absolute; width: 11%; height: 9%; top: 38%; left: 9%; animation: wander 12s ease-in-out infinite; }
.wing { position: absolute; width: 47%; height: 82%; background: #f6bf65; border: 3rpx solid #493323; border-radius: 65% 85% 15% 90%; transform-origin: right bottom; animation: flutter .44s ease-in-out infinite; }
.right-wing { left: 48%; transform-origin: left bottom; border-radius: 85% 65% 90% 15%; background: #ffda90; }
@keyframes flutter { 0%,100% { transform: scaleX(.32); } 50% { transform: scaleX(1); } }
@keyframes wander {
  0%,100% { transform: translate(0,0) rotate(24deg); }
  22% { transform: translate(75%,-190%) rotate(-10deg); }
  42% { transform: translate(230%,-310%) rotate(30deg); }
  57% { transform: translate(110%,-245%) rotate(-25deg); }
  76% { transform: translate(-65%,-105%) rotate(-16deg); }
  90% { transform: translate(-45%,40%) rotate(9deg); }
}
.firefly { position: absolute; width: 10rpx; height: 10rpx; border-radius: 50%; background: #fff3a6; box-shadow: 0 0 12rpx 5rpx rgba(255,207,91,.55); animation: glimmer 6s ease-in-out infinite; }
@keyframes glimmer { 0%,100% { opacity: .12; transform: translate(0,0) scale(.6); } 35% { opacity: 1; transform: translate(20rpx,-39rpx); } 68% { opacity: .7; transform: translate(-12rpx,-30rpx); } }


/* 水壶以壶嘴、肥料袋以袋口为轴，颗粒从同一位置落在土丘上。 */
.can,.bag,.stream,.ripple { position: absolute; opacity: 0; }
.can { left: -5%; top: 25%; width: 32%; height: 25.6%; transform-origin: 96% 40%; animation: pour 1.55s both; }
.bag { left: 48%; top: 32%; width: 26%; height: 29%; transform-origin: 80% 9%; animation: tipBag 1.55s both; }
@keyframes pour {
  0% { transform: translate(-30%,-40%) rotate(-25deg); }
  23%,62% { transform: rotate(40deg); opacity: 1; }
  76% { transform: rotate(5deg); opacity: 1; }
  100% { transform: translate(-25%,-30%); opacity: 0; }
}
@keyframes tipBag {
  0% { transform: translate(-30%,-40%) rotate(-15deg); }
  24%,47%,62% { transform: rotate(-126deg); opacity: 1; }
  38%,55% { transform: rotate(-112deg); opacity: 1; }
  100% { transform: translate(-18%,-38%) rotate(-25deg); opacity: 0; }
}
.stream { width: 6%; height: 6%; left: 23%; top: 33%; animation: spill .48s ease-in both; }
.fx-fertilize .stream { left: 65%; }
.stream:nth-child(3n) { animation-name: spillWide; }
.stream:nth-child(3n + 1) { animation-name: spillNear; }
.grain { width: 65%; height: 65%; border-radius: 50%; background: #edbd62; border: 3rpx solid #684430; }
@keyframes spill { 0% { opacity: 0; } 12%,90% { opacity: 1; } 100% { transform: translate(30%,630%); opacity: 0; } }
@keyframes spillWide { 0% { opacity: 0; } 12%,90% { opacity: 1; } 100% { transform: translate(125%,660%); opacity: 0; } }
@keyframes spillNear { 0% { opacity: 0; } 12%,90% { opacity: 1; } 100% { transform: translate(-80%,670%); opacity: 0; } }
.ripple { top: 73%; left: 14%; width: 28%; height: 7%; border-radius: 50%; border: 4rpx solid #c3edf3; animation: ripple .66s .75s ease-out both; }
.fx-fertilize .ripple { left: 54%; border-color: #f5da84; }
.ripple.second { animation-delay: 1.03s; }
@keyframes ripple { 0% { transform: scale(.15); opacity: 1; } 100% { transform: scale(1.25); opacity: 0; } }
.spoke { position: absolute; left: 45%; top: 0; width: 10%; height: 100%; }
.fx-water .spoke { left: 23%; top: 25%; }
.fx-fertilize .spoke { left: 63%; top: 24%; }
.particle { position: absolute; width: 100%; height: 10%; top: 45%; opacity: 0; animation: scatter 1.24s ease-out both; }
.fx-water .particle { animation: splash .58s ease-out both; }
.fx-fertilize .particle { animation: sprigs 1s ease-out both; }
.fx-tap .particle { animation: love 1.32s ease-out both; }
.spark { position: absolute; top: 35%; left: 8%; width: 84%; height: 30%; background: #ffc459; border-radius: 100%; }
.spark::after { content: ''; position: absolute; width: 100%; height: 100%; background: inherit; border-radius: inherit; transform: rotate(90deg); }
@keyframes splash { 0% { opacity: 0; transform: scale(.2); } 42% { opacity: 1; transform: translateY(-128%) scale(.55); } 100% { opacity: 0; transform: translateY(-82%) scale(.22); } }
@keyframes sprigs { 0% { transform: scale(.1); } 40% { opacity: 1; } 100% { transform: translateY(-320%) rotate(80deg); opacity: 0; } }
@keyframes love { 0% { transform: translateY(-80%) scale(.2); } 40% { opacity: 1; transform: translateY(-265%) scale(1.1); } 100% { transform: translateY(-515%) scale(.55); opacity: 0; } }
@keyframes scatter { 0% { transform: translateY(-120%) scale(.1); } 38% { opacity: 1; transform: translateY(-375%) scale(1.1); } 100% { transform: translateY(-530%) scale(.35); opacity: 0; } }
.paused .plant,.paused .crown,.paused .ornament,.paused .butterfly,.paused .wing,.paused .firefly { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .garden .plant,.garden .growth,.garden .response,.garden .crown,.garden .bud,.garden .ornament,.garden .firefly { animation: none; }
  .butterfly,.fx-water,.fx-fertilize,.fx-upgrade,.fx-combo,.fx-tap { display: none; }
}
</style>
