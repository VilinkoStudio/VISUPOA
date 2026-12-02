# VISUPOA

[English](README.en.md)

VISUPOA 是浏览器端的用户行为判断库。它根据点击、控件操作频率、交互停顿和指针轨迹等信号，计算用户可能处于困惑、烦躁、迷失或受阻状态的分数，并将结果返回给业务代码。

## 判断范围

VISUPOA 主要观察以下行为：

- 点击位置、点击控件类型、相近位置重复点击
- 控件点击频率及短时间内切换控件的次数
- 点击后是否出现 DOM、URL、焦点、表单状态或滚动变化
- 禁用控件点击、被遮挡点击、靠近控件但未命中的点击
- 交互停顿与超时
- 指针速度、路径曲折度、方向变化、抖动和悬停停留
- 输入删除/重填、表单提交和原生校验
- 可见错误提示、脚本异常、资源错误、长任务、离线状态
- 滚动深度、回滚和页面底部触达

判断结果包含四个问题维度和一个参与度参考分：

| 状态 | 说明 |
| --- | --- |
| `confusion` | 困惑：目标不明确、犹豫、误点、反复修改输入 |
| `frustration` | 烦躁：快速重复点击、暴怒点击、点击无响应 |
| `lost` | 迷失：反复滚动、长时间停顿、找不到下一步 |
| `blocked` | 受阻：禁用控件、遮挡、校验失败、网络或脚本异常 |
| `engaged` | 参与度参考分，不作为问题状态 |

## 运行环境

- 现代浏览器，支持 `class`、`const`、`let`、`WeakMap`、`MutationObserver`
- 优先使用 `PointerEvent`，不支持时回退到 `mousemove` / `touchmove`
- 无第三方依赖
- 支持普通 `<script>` 引入和 CommonJS `require`；Node 环境不会自动初始化
```

## 接入

### 引入脚本

```html
<script src="https://vilinkostudio.github.io/VISUPOA/api/v2.js"></script>
```

脚本会在 DOM 就绪后自动初始化，默认每 1500 毫秒产生一次判断结果。

### 订阅结果

```html
<script>
  VISUPOA.on('update', function (result) {
    if (result.warmingUp) return;

    if (result.scores.blocked >= 0.65) {
      // 业务侧处理
    }
  });
</script>
```

`update` 每次采样都会触发，适合由业务自行设置阈值。若只需要稳定状态变化，可监听 `statechange` 或 `trigger`。

`scores` 为 0 到 1 的连续值，具体阈值应结合页面类型、业务目标和线上样本确定。

## 初始化

### 自动初始化

默认情况下，脚本在 DOM 就绪后自动执行 `VISUPOA.init()`。如果脚本在页面加载完成后才被插入，则会立即初始化。

关闭自动初始化：

```html
<script>
  window.__USER_SENSE_AUTO__ = false;
</script>
<script src="v2.js"></script>
```

也可以将配置设为 `false`：

```html
<script>
  window.VISUPOAConfig = false;
</script>
```

之后由业务代码手动初始化：

```js
VISUPOA.init({
  interval: 1500,
  windowMs: 12000
});
```

### 初始化前配置

```html
<script>
  window.VISUPOAConfig = {
    interval: 2000,
    windowMs: 15000,
    onUpdate: function (result) {
      // 可选：与 update 事件二选一或同时使用
    }
  };
</script>
<script src="v2.js"></script>
```

`VISUPOA.init(config)` 可在运行时传入配置。重复调用会先销毁当前实例，已注册的事件监听也会被清除。

## 演示页面

[`demo.html`](demo.html) 是一个无后端的政务办事流程演示，用于观察 VISUPOA 在复杂交互中的输出。

将 `demo.html` 与 `v2.js` 放在同一目录，直接用浏览器打开即可。页面不连接后端，不产生真实业务数据。

演示流程模拟“公租房保障资格申请”，包含以下刻意设置的交互阻碍：

- 页面顶部“在线办理”不可用，实际入口位于侧栏
- 办理须知底部的“下一步”始终不可用
- 侧栏入口被“系统维护公告”遮挡
- 信息填报需先点击不显眼的“暂存”，底部“下一步”才可用
- 表单校验失败时不显示错误文案，只写入 `aria-invalid`
- “重新获取材料清单”前两次点击无响应
- 确认页顶部“确认提交”不可用，底部提交需先勾选承诺
- 第一次提交申请无反馈，第二次才成功

演示页不展示任何 VISUPOA 提示。点击右下角“调试”按钮后，浮层会显示内部状态、分数、关键特征、判断依据和业务事件日志。

调试按钮与调试窗口均使用 `.VISUPOA-debug` 类，VISUPOA 会忽略这些区域的点击和 DOM 变化。

## 配置项

配置可以通过 `window.VISUPOAConfig` 或 `VISUPOA.init(config)` 传入。

| 配置 | 默认值 | 说明 |
| --- | ---: | --- |
| `interval` | `1500` | 判断周期，毫秒，范围 500–10000 |
| `windowMs` | `12000` | 统计窗口，毫秒，范围 3000–60000 |
| `warmupMs` | `2500` | 会话预热时间，期间不触发内部状态 |
| `routeWarmupMs` | `1500` | SPA 路由切换后的预热时间 |
| `interactionTimeoutMs` | `9000` | 交互停顿判定阈值 |
| `responseTimeoutMs` | `2200` | 点击后等待可见响应的超时时间 |
| `hoverHesitationMs` | `1300` | 控件悬停多久后离开视为犹豫 |
| `rageWindowMs` | `1000` | 暴怒点击判定窗口 |
| `rageDistance` | `36` | 暴怒点击的空间距离，像素 |
| `triggerScore` | `0.56` | 内部状态触发阈值 |
| `exitScore` | `0.36` | 内部状态退出阈值 |
| `triggerAfter` | `2` | 连续达到阈值的采样次数后触发 |
| `resolveAfter` | `2` | 连续低于退出阈值的采样次数后结束 |
| `cooldownMs` | `20000` | 同一状态结束后的再次触发冷却时间 |
| `maxPathPoints` | `600` | 轨迹最大缓存点数 |
| `maxClicks` | `160` | 点击记录最大缓存条数 |
| `maxEvents` | `200` | 输入事件最大缓存条数 |
| `sections` | `[]` | 区域停留统计配置 |
| `trackRoute` | `true` | 是否监听 SPA 路由 |
| `collect` | 见下文 | 采集项开关 |
| `onUpdate` | `null` | 每次采样后的回调 |
| `onStateChange` | `null` | 内部稳定状态变化回调 |
| `onTrigger` | `null` | 内部问题片段开始时触发一次 |

### collect

```js
VISUPOA.init({
  collect: {
    pointer: true,
    clicks: true,
    scroll: true,
    input: true,
    errors: true,
    performance: true,
    resourceErrors: true
  }
});
```

| 字段 | 说明 |
| --- | --- |
| `pointer` | 指针轨迹、悬停犹豫 |
| `clicks` | 点击、响应判断、暴怒点击 |
| `scroll` | 滚动深度、回滚、底部触达 |
| `input` | 输入、表单校验、提交事件 |
| `errors` | 可见错误、脚本异常 |
| `performance` | `longtask` 长任务 |
| `resourceErrors` | 同源脚本/样式加载失败 |

### sections

`sections` 用于统计指定区域在视口中的累计可见时间。

```js
VISUPOA.init({
  sections: [
    '#step-1',
    { selector: '#step-2', label: '第二步' }
  ]
});
```

统计结果位于 `features.sectionDwell`，单位为秒。运行时可通过 `VISUPOA.setSections()` 更新：

```js
VISUPOA.setSections([
  { selector: '.checkout-form', label: '结算表单' }
]);
```

## API

| 方法/属性 | 说明 |
| --- | --- |
| `VISUPOA.init(config?)` | 初始化并启动。重复调用会销毁旧实例 |
| `VISUPOA.destroy()` | 停止采集，清理监听、定时器、观察器，恢复 history 方法 |
| `VISUPOA.getState()` | 返回最近一次结果；首次采样前为 `null` |
| `VISUPOA.getDiagnostics(result?)` | 返回可读的多行诊断文本 |
| `VISUPOA.getConfig()` | 返回当前配置副本 |
| `VISUPOA.isRunning()` | 返回是否正在运行 |
| `VISUPOA.on(event, handler)` | 订阅事件，返回当前实例 |
| `VISUPOA.off(event, handler)` | 取消订阅 |
| `VISUPOA.setThresholds(partial)` | 调整内部状态阈值 |
| `VISUPOA.setSections(list)` | 更新区域统计配置 |
| `VISUPOA.STATES` | 问题状态数组 |
| `VISUPOA.VERSION` | 当前版本号 |

### getConfig

返回配置的浅拷贝。`collect` 和 `sections` 会复制一层，但 `sections` 内的对象仍与内部配置共享引用。

### setThresholds

在线调整内部状态判断参数。该方法不会改变 `scores` 的计算方式。

```js
VISUPOA.setThresholds({
  triggerScore: 0.62,
  exitScore: 0.38,
  triggerAfter: 3,
  resolveAfter: 2,
  cooldownMs: 30000,
  interactionTimeoutMs: 10000,
  responseTimeoutMs: 2500,
  rageWindowMs: 1200,
  rageDistance: 40,
  hoverHesitationMs: 1500
});
```

如业务完全按 `scores` 自行判断，可不使用此方法。

## 事件

| 事件 | 触发时机 | 说明 |
| --- | --- | --- |
| `update` | 每次采样后 | 返回完整结果，适合业务自定义阈值 |
| `statechange` | 内部稳定状态变化时 | 状态值包括 `neutral`、`confusion`、`frustration`、`lost`、`blocked` |
| `trigger` | 进入新的内部问题片段时 | 每个片段触发一次，不代表已展示提示 |

## 返回结果

`update`、`getState()` 和 `onUpdate` 返回同一结构：

```js
{
  version: '2.0.0',
  features: { ... },
  scores: {
    confusion: 0,
    frustration: 0,
    lost: 0,
    blocked: 0,
    engaged: 0
  },
  rawScores: { ... },
  dominant: 'neutral',
  activeState: null,
  candidateState: null,
  confidence: 0,
  triggered: false,
  newEpisode: false,
  justEnded: false,
  episodeId: 0,
  activeSinceSec: 0,
  warmingUp: true,
  reasons: [],
  activeReasons: [],
  timestamp: 1730000000000
}
```

### 顶层字段

| 字段 | 说明 |
| --- | --- |
| `scores` | 平滑后的 0–1 分数 |
| `rawScores` | 未平滑的原始分数，用于调试 |
| `dominant` | 内部当前状态，未触发时为 `neutral` |
| `activeState` | 当前激活的问题状态，可能为 `null` |
| `candidateState` | 得分最高且达到内部阈值的候选状态 |
| `confidence` | 当前状态或候选状态的分数，不是概率 |
| `triggered` | 内部问题片段是否激活 |
| `newEpisode` | 本次采样是否进入新片段 |
| `justEnded` | 本次采样是否结束片段 |
| `episodeId` | 内部问题片段编号 |
| `activeSinceSec` | 当前片段持续秒数 |
| `warmingUp` | 是否处于预热期 |
| `reasons` | 本次命中的全部证据 |
| `activeReasons` | 当前激活状态对应的证据 |
| `timestamp` | 采样时间戳 |

### features 字段

#### 轨迹

| 字段 | 说明 |
| --- | --- |
| `speed` | 鼠标平均速度，px/s |
| `pathLength` | 轨迹总长度，px |
| `tortuosity` | 路径曲折度 |
| `directionChanges` | 方向突变次数 |
| `reversals` | 反向次数 |
| `jitter` | 速度抖动系数 |
| `curvature` | 平均转角 |
| `chaosScore` | 轨迹紊乱度，0–1 |
| `pathEfficiency` | 路径效率，越接近 1 越直接 |
| `stillRatio` | 慢速移动时间占比 |
| `mouseSamples` | 鼠标采样点数 |
| `touchSamples` | 触摸采样点数 |
| `pointerSamples` | 指针采样点总数 |

#### 点击与控件

| 字段 | 说明 |
| --- | --- |
| `clickCount` | 窗口内点击次数 |
| `clickRate` | 总点击率，次/秒 |
| `controlClicks` | 交互控件点击次数 |
| `controlClickRate` | 控件点击率，次/秒 |
| `distinctControlTargets` | 点击过的不同控件数 |
| `clickDispersion` | 点击位置离散度，px |
| `repeatClickRatio` | 相近位置重复点击比例 |
| `rapidTargetSwitches` | 短时间内切换控件次数 |
| `misclickRate` | 非交互区域点击比例 |
| `misclicks` | 非交互区域点击次数 |
| `coveredClicks` | 被上层元素遮挡的点击次数 |
| `nearMissClicks` | 靠近但未命中控件的点击次数 |
| `rageClicks` | 暴怒点击片段数 |
| `deadClicks` | 点击后无可感知响应的次数 |
| `deadClickRate` | 无响应点击占可追踪点击比例 |
| `disabledAttempts` | 操作禁用控件次数 |
| `hoverHesitations` | 悬停后离开次数 |
| `waitingSec` | 未完成点击的最长等待秒数 |
| `unresolvedClicks` | 仍在等待响应的点击数量 |

#### 输入与表单

| 字段 | 说明 |
| --- | --- |
| `inputActivity` | 输入事件次数 |
| `editChurn` | 删除/清空比例 |
| `submitCount` | 表单提交次数 |
| `invalidEvents` | 原生校验失败事件数 |
| `validationSignals` | 表单校验信号总数 |

#### 滚动

| 字段 | 说明 |
| --- | --- |
| `scrollDepth` | 当前滚动深度，0–1 |
| `maxScrollDepth` | 窗口内最大滚动深度 |
| `scrollBackForth` | 是否反复上下滚动 |
| `scrollReversals` | 滚动方向反转次数 |
| `bottomHits` | 到达底部的次数 |
| `scrollEventCount` | 滚动采样点数 |

#### 时间与页面状态

| 字段 | 说明 |
| --- | --- |
| `idleSec` | 距最近一次有效交互的秒数 |
| `pointerIdleSec` | 距最近一次指针移动的秒数 |
| `interactionTimedOut` | 是否超过 `interactionTimeoutMs` |
| `sessionSec` | 当前会话时间 |
| `routeAgeSec` | 当前路由持续时间 |
| `routeChanges` | 路由变化次数 |
| `hiddenSec` | 页面隐藏累计时间 |
| `offline` | 是否离线 |
| `modalOpen` | 是否存在可见模态框 |

#### 错误与性能

| 字段 | 说明 |
| --- | --- |
| `errorSignals` | 可见错误提示数量 |
| `validationErrors` | 可见校验错误数量 |
| `technicalErrors` | 技术、网络或加载错误提示数量 |
| `notFoundErrors` | 无结果提示数量 |
| `alertErrors` | 通用 alert 数量 |
| `runtimeErrors` | 运行时脚本异常数量 |
| `resourceErrors` | 同源资源加载失败数量 |
| `errorAgeSec` | 最近错误距今秒数 |
| `lastErrorKind` | 最近错误类型 |
| `longTaskCount` | 长任务数量 |
| `maxLongTask` | 最长任务耗时，ms |

#### 其他

| 字段 | 说明 |
| --- | --- |
| `inputMode` | 最近输入方式 |
| `sectionDwell` | 区域累计可见秒数 |

## 阈值设置

`scores` 是行为证据的加权平滑值，不是概率，也不代表真实用户满意度。阈值应结合页面类型和业务样本进行调整。

基本流程：

1. 检查 `warmingUp`，预热期内不展示提示。
2. 读取 `scores` 中需要关注的状态。
3. 使用业务阈值判断是否处理。
4. 增加冷却时间，避免同一问题在每个采样周期重复触发。
5. 记录用户关闭提示的行为，在合理时间内不再提示。

示例阈值仅用于说明结构：

```js
const thresholds = {
  blocked: 0.65,
  frustration: 0.68,
  confusion: 0.65,
  lost: 0.62
};
```

## 使用示例

### 自定义提示与冷却

```html
<script src="v2.js"></script>
<script>
  (function () {
    let lastShownAt = 0;
    const cooldown = 30000;

    const thresholds = {
      blocked: 0.68,
      frustration: 0.70,
      confusion: 0.66,
      lost: 0.62
    };

    function showHelp(type, result) {
      // 在此实现业务提示
    }

    VISUPOA.on('update', function (result) {
      if (result.warmingUp) return;

      const now = Date.now();
      if (now - lastShownAt < cooldown) return;

      let type = null;
      if (result.scores.blocked >= thresholds.blocked) {
        type = 'blocked';
      } else if (result.scores.frustration >= thresholds.frustration) {
        type = 'frustration';
      } else if (result.scores.confusion >= thresholds.confusion) {
        type = 'confusion';
      } else if (result.scores.lost >= thresholds.lost) {
        type = 'lost';
      }

      if (!type) return;

      lastShownAt = now;
      showHelp(type, result);
    });
  })();
</script>
```

### 仅限特定页面初始化

```html
<script>
  window.__USER_SENSE_AUTO__ = false;
</script>
<script src="v2.js"></script>
<script>
  if (location.pathname.startsWith('/checkout')) {
    VISUPOA.on('update', function (result) {
      // 仅处理结算页数据
    });
    VISUPOA.init({ interval: 1500 });
  }
</script>
```

### 调试

```js
const debug = new URLSearchParams(location.search).has('VISUPOA_debug');

if (debug) {
  VISUPOA.on('update', function (result) {
    console.log(VISUPOA.getDiagnostics(result));
    console.table(result.scores);
  });
}
```

`getDiagnostics()` 输出内部状态、分数、关键特征和判断依据。结构化数据可通过 `getState()` 获取。

### 组件生命周期

```js
function onVISUPOAUpdate(result) {
  // 业务处理
}

VISUPOA.on('update', onVISUPOAUpdate);

// 组件卸载时
VISUPOA.off('update', onVISUPOAUpdate);
```

如果判断范围是整个页面，在应用入口订阅一次即可，无需每个组件单独订阅。

## 隐私与性能

### 数据处理

- 不发送网络请求
- 不使用 `localStorage`、`sessionStorage` 或 Cookie
- 不读取输入框内容，仅记录输入长度
- 错误提示文本仅用于本地判断，不进入公开结果字段
- 行为数据保存在内存中，并受缓存上限约束
- 页面刷新或调用 `destroy()` 后数据丢失

### 性能

- 轨迹、点击、输入、滚动和错误记录均有数量上限
- 指针移动按最小间隔采样
- 页面隐藏时停止判断
- 使用 `MutationObserver` 监听必要属性，避免全页轮询
- 可通过 `collect` 关闭不需要的采集项

页面较复杂时，建议先使用默认配置观察性能，再按需关闭采集项。

### SPA 路由

默认监听 `pushState`、`replaceState`、`popstate` 和 `hashchange`。路由变化后，当前路由的采集数据会被清空，判断状态会重置。

`pushState` 和 `replaceState` 会被临时包装，调用 `destroy()` 后恢复。

## 已知限制

- 判断基于启发式规则，不是确定性诊断。
- 跨域 iframe 内部无法观察。
- 封闭的 Shadow DOM 内部结构无法观察。开放的 Shadow DOM 点击事件通常可以获取，但内部错误提示不一定能被发现。
- Canvas、WebGL、页面外跳转和浏览器原生弹窗可能缺少 DOM 响应证据。
- 无响应点击基于“可感知响应”判断，后台请求或纯本地状态变化可能造成误判。
- 首次加载和 SPA 路由切换后存在预热期。
- 提示频率、关闭状态、用户拒绝和跨页面去重需要由业务侧处理。
