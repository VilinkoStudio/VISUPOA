(function (root, factory) {
  'use strict';

  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UserSense = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (global) {
  'use strict';

  var VERSION = '2.0.0';
  var isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

  var now = function () { return Date.now(); };
  var clamp = function (value, min, max) { return Math.max(min, Math.min(max, value)); };
  var toNumber = function (value, fallback) {
    var number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };

  var PROBLEM_STATES = ['confusion', 'frustration', 'lost', 'blocked'];

  var STATE_LABELS = {
    neutral: '正常',
    confusion: '困惑',
    frustration: '烦躁',
    lost: '迷路',
    blocked: '受阻',
    engaged: '参与'
  };

  var INTERACTIVE_SELECTOR = [
    'a[href]',
    'button',
    'input:not([type="hidden"])',
    'select',
    'textarea',
    'summary',
    'label',
    '[contenteditable=""]',
    '[contenteditable="true"]',
    '[role="button"]',
    '[role="link"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="switch"]',
    '[role="tab"]',
    '[role="menuitem"]',
    '[role="menuitemcheckbox"]',
    '[role="menuitemradio"]',
    '[role="option"]',
    '[role="combobox"]',
    '[role="textbox"]',
    '[role="searchbox"]',
    '[role="slider"]',
    '[role="spinbutton"]',
    '[tabindex]:not([tabindex="-1"])',
    '[onclick]'
  ].join(',');

  var ERROR_SELECTOR = [
    '[role="alert"]',
    '[aria-live="assertive"]',
    '[aria-invalid="true"]',
    '.error',
    '.is-error',
    '.invalid',
    '.invalid-feedback',
    '.field-error',
    '.form-error',
    '.toast-error',
    '.alert-danger',
    '.ant-form-item-explain-error',
    '.el-form-item__error',
    '.van-field__error-message',
    '[class*="error"]',
    '[class*="Error"]',
    '[class*="fail"]',
    '[class*="Fail"]',
    '[data-error="true"]'
  ].join(',');

  var TECH_ERROR_RE = /(网络|连接失败|服务器|系统繁忙|服务不可用|超时|加载失败|请求失败|操作失败|出错了|发生错误|错误|异常|稍后重试|无法加载|无法连接|network|server error|timeout|timed out|failed to load|unavailable|connection|something went wrong|try again|error)/i;
  var VALIDATION_ERROR_RE = /(必填|请填写|请输入|请选择|格式|无效|不正确|不合法|不一致|不能为空|至少|最多|required|invalid|please (enter|select|choose)|must be|too short|too long)/i;
  var EXTRA_VALIDATION_RE = /(已被注册|已注册|已存在|已被使用|不匹配|验证码|手机号|邮箱)/i;
  var NOT_FOUND_RE = /(无结果|没有找到|未找到|暂无数据|no results?|not found|nothing found)/i;
  var SUCCESS_RE = /(成功|已完成|已保存|saved|success|successfully|完成)/i;
  var SUCCESS_NEGATION_RE = /(未|不|没有|无法|not)\s*(成功|完成|保存|saved|success)/i;
  var NO_ERROR_RE = /(0\s*(个)?错误|no errors?|error[-\s]?free)/i;

  var DEFAULTS = {
    interval: 1500,
    windowMs: 12000,
    warmupMs: 2500,
    routeWarmupMs: 1500,
    interactionTimeoutMs: 9000,
    responseTimeoutMs: 2200,
    hoverHesitationMs: 1300,
    rageWindowMs: 1000,
    rageDistance: 36,
    triggerScore: 0.56,
    exitScore: 0.36,
    triggerAfter: 2,
    resolveAfter: 2,
    cooldownMs: 20000,
    maxPathPoints: 600,
    maxClicks: 160,
    maxEvents: 200,
    sections: [],
    trackRoute: true,
    collect: {
      pointer: true,
      clicks: true,
      scroll: true,
      input: true,
      errors: true,
      performance: true,
      resourceErrors: true
    },
    onUpdate: null,
    onStateChange: null,
    onTrigger: null
  };

  function safeCall(fn, context, value) {
    if (typeof fn !== 'function') return;
    try {
      fn.call(context, value);
    } catch (error) {
      if (typeof console !== 'undefined' && console.error) console.error('[UserSense] callback error:', error);
    }
  }

  function isElement(node) {
    return !!node && typeof node === 'object' && node.nodeType === 1 && typeof node.tagName === 'string';
  }

  function matchesSelector(element, selector) {
    if (!isElement(element) || typeof element.matches !== 'function') return false;
    try { return element.matches(selector); } catch (error) { return false; }
  }

  function parentOf(node) {
    if (!node) return null;
    if (node.parentElement) return node.parentElement;
    var parent = node.parentNode;
    if (parent && parent.host) return parent.host;
    return null;
  }

  function isVisible(element) {
    if (!isElement(element)) return false;
    if (element.hidden) return false;
    if (element.getAttribute && element.getAttribute('aria-hidden') === 'true') return false;
    if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) return false;
    try {
      var style = global.getComputedStyle(element);
      if (!style) return true;
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
      if (parseFloat(style.opacity) === 0) return false;
    } catch (error) {}
    return true;
  }

  function isConnected(element) {
    if (!isElement(element)) return false;
    if (typeof element.isConnected === 'boolean') return element.isConnected;
    return !!(document.documentElement && document.documentElement.contains(element));
  }

  function isOwnUI(node) {
    var element = isElement(node) ? node : (node && node.parentElement);
    if (!element || typeof element.closest !== 'function') return false;
    try {
      return !!element.closest('.usersense-panel, .usersense-debug');
    } catch (error) {
      return false;
    }
  }

  function deepTarget(event) {
    if (!event) return null;
    if (typeof event.composedPath === 'function') {
      var path = event.composedPath();
      if (path && path[0]) return path[0];
    }
    return event.target || null;
  }

  function findInteractive(node) {
    var element = isElement(node) ? node : (node && node.parentElement);
    if (!element) return null;

    var current = element;
    for (var depth = 0; current && depth < 10; depth++) {
      if (matchesSelector(current, INTERACTIVE_SELECTOR)) return current;
      current = parentOf(current);
    }

    current = element;
    for (var cursorDepth = 0; current && cursorDepth < 4; cursorDepth++) {
      if (current !== document.body && current !== document.documentElement) {
        try {
          var style = global.getComputedStyle(current);
          if (style && style.cursor === 'pointer' && style.pointerEvents !== 'none') return current;
        } catch (error) {}
      }
      current = parentOf(current);
    }
    return null;
  }

  function isDisabled(element) {
    if (!isElement(element)) return false;
    if (typeof element.disabled === 'boolean' && element.disabled) return true;
    if (element.getAttribute && element.getAttribute('aria-disabled') === 'true') return true;
    if (typeof element.closest === 'function') {
      try {
        if (element.closest('fieldset[disabled]')) return true;
      } catch (error) {}
    }
    return false;
  }

  function isEditable(element) {
    if (!isElement(element)) return false;
    var tag = element.tagName.toLowerCase();
    if (tag === 'textarea' || tag === 'select') return true;
    if (tag === 'input') {
      var type = (element.getAttribute('type') || 'text').toLowerCase();
      return type !== 'hidden' && type !== 'button' && type !== 'submit' && type !== 'reset' && type !== 'checkbox' && type !== 'radio' && type !== 'image';
    }
    return element.isContentEditable === true;
  }

  function inputLength(element) {
    if (!isElement(element)) return 0;
    if (typeof element.value === 'string') return element.value.length;
    if (element.isContentEditable) return (element.textContent || '').length;
    return 0;
  }

  function compactText(element) {
    if (!isElement(element)) return '';
    var text = '';
    if (element.getAttribute) text = element.getAttribute('aria-label') || '';
    if (!text) text = element.textContent || '';
    return String(text).replace(/\s+/g, ' ').trim().slice(0, 160);
  }

  function elementKey(element) {
    if (!isElement(element)) return '';
    if (!elementKey._map) {
      elementKey._map = typeof WeakMap === 'function' ? new WeakMap() : null;
      elementKey._seq = 0;
    }
    if (!elementKey._map) return 'element';
    if (!elementKey._map.has(element)) {
      elementKey._seq += 1;
      elementKey._map.set(element, 'e' + elementKey._seq);
    }
    return elementKey._map.get(element);
  }

  function describeTarget(element) {
    if (!isElement(element)) return null;
    var tag = element.tagName.toLowerCase();
    var type = element.getAttribute ? (element.getAttribute('type') || '') : '';
    var role = element.getAttribute ? (element.getAttribute('role') || '') : '';
    var label = '';
    if (element.getAttribute) {
      label = element.getAttribute('aria-label') || element.getAttribute('title') || element.id || element.getAttribute('name') || '';
    }
    return {
      key: elementKey(element),
      label: String(label || tag).slice(0, 60),
      kind: role ? (tag + '[role=' + role + ']') : (tag + (type ? '[type=' + type + ']' : '')),
      tag: tag,
      role: role,
      href: element.getAttribute ? String(element.getAttribute('href') || '').slice(0, 180) : ''
    };
  }

  function closestScope(element) {
    if (!isElement(element) || typeof element.closest !== 'function') return null;
    try {
      return element.closest('form, dialog, [role="dialog"], [aria-modal="true"]');
    } catch (error) {
      return null;
    }
  }

  function normalizeSections(list) {
    if (!Array.isArray(list)) return [];
    var result = [];
    for (var i = 0; i < list.length && result.length < 30; i++) {
      var item = list[i];
      if (typeof item === 'string' && item.trim()) {
        result.push({ selector: item.trim(), label: item.trim() });
      } else if (item && typeof item.selector === 'string' && item.selector.trim()) {
        result.push({
          selector: item.selector.trim(),
          label: String(item.label || item.selector).slice(0, 60)
        });
      }
    }
    return result;
  }

  function buildConfig(input) {
    var user = input && typeof input === 'object' ? input : {};
    var config = Object.assign({}, DEFAULTS);

    Object.keys(user).forEach(function (key) {
      if (key === 'collect' || key === 'sections' || key === 'business' ||
        key === 'autoUI' || key === 'debug' || key === 'uiAutoHideMs' || key === 'suppressMs') return;
      config[key] = user[key];
    });

    config.collect = Object.assign({}, DEFAULTS.collect, user.collect || {});
    Object.keys(config.collect).forEach(function (key) {
      config.collect[key] = config.collect[key] !== false;
    });

    config.sections = normalizeSections(user.sections);
    config.trackRoute = config.trackRoute !== false;

    config.interval = clamp(Math.round(toNumber(config.interval, 1500)), 500, 10000);
    config.windowMs = clamp(Math.round(toNumber(config.windowMs, 12000)), 3000, 60000);
    config.warmupMs = clamp(Math.round(toNumber(config.warmupMs, 2500)), 0, 30000);
    config.routeWarmupMs = clamp(Math.round(toNumber(config.routeWarmupMs, 1500)), 0, 30000);
    config.interactionTimeoutMs = clamp(Math.round(toNumber(config.interactionTimeoutMs, 9000)), 3000, 120000);
    config.responseTimeoutMs = clamp(Math.round(toNumber(config.responseTimeoutMs, 2200)), 600, 15000);
    config.hoverHesitationMs = clamp(Math.round(toNumber(config.hoverHesitationMs, 1300)), 500, 10000);
    config.rageWindowMs = clamp(Math.round(toNumber(config.rageWindowMs, 1000)), 300, 3000);
    config.rageDistance = clamp(Math.round(toNumber(config.rageDistance, 36)), 10, 120);
    config.triggerScore = clamp(toNumber(config.triggerScore, 0.56), 0.3, 0.95);
    config.exitScore = clamp(toNumber(config.exitScore, 0.36), 0.1, 0.9);
    if (config.exitScore >= config.triggerScore) {
      config.exitScore = Math.max(0.1, config.triggerScore - 0.15);
    }
    config.triggerAfter = clamp(Math.round(toNumber(config.triggerAfter, 2)), 1, 10);
    config.resolveAfter = clamp(Math.round(toNumber(config.resolveAfter, 2)), 1, 10);
    config.cooldownMs = clamp(Math.round(toNumber(config.cooldownMs, 20000)), 0, 120000);
    config.maxPathPoints = clamp(Math.round(toNumber(config.maxPathPoints, 600)), 100, 2000);
    config.maxClicks = clamp(Math.round(toNumber(config.maxClicks, 160)), 20, 500);
    config.maxEvents = clamp(Math.round(toNumber(config.maxEvents, 200)), 40, 500);

    config.onUpdate = typeof config.onUpdate === 'function' ? config.onUpdate : null;
    config.onStateChange = typeof config.onStateChange === 'function' ? config.onStateChange : null;
    config.onTrigger = typeof config.onTrigger === 'function' ? config.onTrigger : null;

    return config;
  }

  function pushCapped(array, value, max) {
    array.push(value);
    if (array.length > max) array.splice(0, array.length - max);
  }

  class Collector {
    constructor(config) {
      this.cfg = config;
      var start = now();

      this.startTime = start;
      this.routeStart = start;
      this.routeId = 1;
      this.routeChanges = 0;
      this.url = isBrowser ? global.location.href : '';

      this.lastActivity = start;
      this.lastInteraction = start;
      this.lastAction = start;
      this.lastPointerMove = start;
      this.lastPointerType = '';

      this.mousePath = [];
      this.touchPath = [];
      this.clicks = [];
      this.rageClicks = [];
      this.deadClicks = [];
      this.blockedAttempts = [];
      this.hesitations = [];
      this.scrolls = [];
      this.inputs = [];
      this.submits = [];
      this.formErrors = [];
      this.errors = [];
      this.techErrors = [];
      this.longTasks = [];
      this.sectionDwell = {};

      this._bound = false;
      this._handlers = [];
      this._timers = new Set();
      this._dwellTimer = null;
      this._sectionCache = [];
      this._lastDwellTick = start;
      this._sections = [];

      this._lastMoveSample = 0;
      this._lastScrollRecord = 0;
      this._lastScrollTarget = null;
      this._scrollTimer = null;

      this._pendingClicks = [];
      this._hover = null;
      this._lastRageAt = 0;
      this._lastBlockedAttempt = null;
      this._lastInputLength = Object.create(null);

      this._mutationObserver = null;
      this._blockerQueue = [];
      this._blockerTimer = null;
      this._lastBlockerKey = '';
      this._lastBlockerAt = 0;

      this._longTaskObserver = null;
      this._historyPatches = [];
      this._onResume = null;
      this._routeHandler = null;

      this._hiddenAt = 0;
      this.hiddenDuration = 0;
      this._offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    }

    bind() {
      if (!isBrowser || this._bound) return this;
      this._bound = true;
      var self = this;

      if (typeof global.PointerEvent !== 'undefined') {
        if (this.cfg.collect.pointer) {
          this._on(document, 'pointermove', function (event) { self._onPointerMove(event); }, { capture: true, passive: true });
          this._on(document, 'pointerover', function (event) { self._onPointerOver(event); }, { capture: true, passive: true });
          this._on(document, 'pointerout', function (event) { self._onPointerOut(event); }, { capture: true, passive: true });
        }
        if (this.cfg.collect.pointer || this.cfg.collect.clicks) {
          this._on(document, 'pointerdown', function (event) { self._onPointerDown(event); }, { capture: true, passive: true });
        }
      } else {
        if (this.cfg.collect.pointer) {
          this._on(document, 'mousemove', function (event) {
            self._recordPointer(event.clientX, event.clientY, 'mouse', now());
          }, { capture: true, passive: true });
          this._on(document, 'touchmove', function (event) {
            var touch = event.touches && event.touches[0];
            if (touch) self._recordPointer(touch.clientX, touch.clientY, 'touch', now());
          }, { capture: true, passive: true });
        }
        if (this.cfg.collect.pointer || this.cfg.collect.clicks) {
          this._on(document, 'mousedown', function (event) { self._onPointerDown(event); }, { capture: true, passive: true });
        }
      }

      if (this.cfg.collect.clicks) {
        this._on(document, 'click', function (event) { self._onClick(event); }, { capture: true, passive: true });
      }
      this._on(document, 'keydown', function () {
        var t = now();
        self.lastActivity = t;
        self.lastInteraction = t;
      }, { capture: true, passive: true });

      if (this.cfg.collect.input) {
        this._on(document, 'input', function (event) { self._onInput(event); }, { capture: true, passive: true });
        this._on(document, 'focusin', function (event) { self._onFocusIn(event); }, { capture: true, passive: true });
        this._on(document, 'invalid', function (event) { self._onInvalid(event); }, { capture: true, passive: true });
        this._on(document, 'submit', function (event) { self._onSubmit(event); }, { capture: true, passive: true });
      }
      if (this.cfg.collect.scroll) {
        this._on(global, 'scroll', function (event) { self._onScroll(event); }, { capture: true, passive: true });
      }

      this._on(document, 'visibilitychange', function () { self._onVisibility(); }, { passive: true });
      this._on(global, 'offline', function () { self._offline = true; }, { passive: true });
      this._on(global, 'online', function () { self._offline = false; }, { passive: true });

      if (this.cfg.collect.errors) {
        this._on(global, 'error', function (event) { self._onError(event); }, { capture: true, passive: true });
        this._on(global, 'unhandledrejection', function () { self._pushTechError('promise'); }, { passive: true });
      }

      if (this.cfg.trackRoute) this._setupRouteHooks();
      if (this.cfg.collect.clicks || this.cfg.collect.errors) this._setupMutationObserver();
      if (this.cfg.collect.performance) this._setupPerformanceObserver();
      if (this.cfg.collect.errors) {
        this._setTimer(function () {
          if (document.body) self._scanSubtree(document.body, now(), 8);
        }, 800);
      }

      if (this._sections.length) this._startSectionTimer();
      return this;
    }

    _on(target, type, handler, options) {
      if (!target || typeof target.addEventListener !== 'function') return;
      var opts = Object.assign({ passive: true }, options || {});
      target.addEventListener(type, handler, opts);
      this._handlers.push({ target: target, type: type, handler: handler, options: opts });
    }

    _setTimer(fn, delay) {
      var self = this;
      var id = setTimeout(function () {
        self._timers.delete(id);
        try {
          fn();
        } catch (error) {
          if (typeof console !== 'undefined' && console.error) console.error('[UserSense] timer error:', error);
        }
      }, Math.max(0, delay));
      this._timers.add(id);
      return id;
    }

    _clearTimer(id) {
      if (!id) return;
      clearTimeout(id);
      this._timers.delete(id);
    }

    _recordPointer(x, y, type, t) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      var touch = type === 'touch';
      var gap = touch ? 24 : 16;
      if (t - this._lastMoveSample < gap) return;
      this._lastMoveSample = t;

      var point = { x: x, y: y, t: t, type: type };
      var path = touch ? this.touchPath : this.mousePath;
      pushCapped(path, point, this.cfg.maxPathPoints);

      this.lastPointerMove = t;
      this.lastActivity = t;
      this.lastPointerType = type;

      if (this._hover && this._hover.el && !touch) {
        var last = this._hover.lastPoint;
        if (last) this._hover.moved += Math.hypot(x - last.x, y - last.y);
        this._hover.lastPoint = point;
      }
    }

    _onPointerMove(event) {
      if (!event || event.isPrimary === false) return;
      if (!this.cfg.collect.pointer && !this.cfg.collect.clicks) return;
      if (isOwnUI(deepTarget(event))) return;
      var type = event.pointerType === 'touch' ? 'touch' : 'mouse';
      this._recordPointer(event.clientX, event.clientY, type, now());
    }

    _onPointerDown(event) {
      if (!event || event.isPrimary === false) return;
      var target = deepTarget(event);
      if (isOwnUI(target)) return;

      var t = now();
      this.lastActivity = t;
      this.lastInteraction = t;

      if (event.button !== undefined && event.button !== 0) return;
      var element = findInteractive(target);
      if (element && isDisabled(element)) {
        this._recordBlockedAttempt(element, t, 'disabled-pointerdown');
      }
    }

    _onPointerOver(event) {
      if (!event || event.pointerType === 'touch' || event.isPrimary === false) return;
      var target = deepTarget(event);
      if (isOwnUI(target)) return;
      var element = findInteractive(target);
      if (!element || isOwnUI(element)) return;

      if (this._hover && this._hover.el === element) return;
      if (this._hover) this._endHover(null);

      this._hover = {
        el: element,
        key: elementKey(element),
        start: now(),
        moved: 0,
        clicked: false,
        lastPoint: null
      };
    }

    _onPointerOut(event) {
      if (!event || event.pointerType === 'touch') return;
      if (!this._hover) return;
      var next = findInteractive(event.relatedTarget);
      if (next && next === this._hover.el) return;
      this._endHover(next);
    }

    _endHover() {
      var hover = this._hover;
      this._hover = null;
      if (!hover || hover.clicked) return;

      var duration = now() - hover.start;
      if (duration < this.cfg.hoverHesitationMs) return;
      if (!hover.el || !isConnected(hover.el)) return;
      if (hover.moved > 300) return;

      pushCapped(this.hesitations, {
        t: now(),
        targetKey: hover.key,
        targetLabel: describeTarget(hover.el).label,
        duration: duration
      }, 40);
    }

    _onClick(event) {
      if (!event || event.isTrusted === false) return;
      var rawTarget = deepTarget(event);
      if (isOwnUI(rawTarget)) return;

      var t = now();
      var x = Number(event.clientX);
      var y = Number(event.clientY);
      var keyboard = event.detail === 0;
      var rect = rawTarget && typeof rawTarget.getBoundingClientRect === 'function'
        ? rawTarget.getBoundingClientRect()
        : null;

      if ((keyboard || !Number.isFinite(x) || !Number.isFinite(y)) && rect) {
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
      if (!Number.isFinite(x)) x = 0;
      if (!Number.isFinite(y)) y = 0;

      var element = findInteractive(rawTarget);
      var disabled = !!(element && isDisabled(element));
      var stack = this._elementsAtPoint(x, y);
      var underlying = this._firstInteractive(stack);
      var covered = !!(element === null && underlying &&
        !(rawTarget && underlying.contains && (underlying === rawTarget || underlying.contains(rawTarget))));
      var near = (!element && !underlying) ? this._findNearbyInteractive(x, y) : null;

      var info = element ? describeTarget(element) : null;
      var excluded = element ? this._isNavigationExcluded(element) : false;
      var nativePopup = element ? this._isNativePopupTarget(element) : false;
      var trackable = !!(element && !disabled && !excluded && !nativePopup && this._shouldTrackResponse(element));
      var pointerType = keyboard ? 'keyboard' : (event.pointerType || 'mouse');

      var click = {
        x: x,
        y: y,
        t: t,
        pointerType: pointerType,
        keyboard: keyboard,
        interactive: !!element,
        disabled: disabled,
        misclick: !element,
        nearMiss: !!near,
        covered: covered,
        tracked: trackable,
        response: trackable ? 'pending' : 'ignored',
        targetKey: info ? info.key : '',
        targetLabel: info ? info.label : '',
        targetKind: info ? info.kind : '',
        hrefBefore: global.location.href,
        activeBefore: document.activeElement,
        stateBefore: element ? this._snapshotState(element) : null,
        scrollBefore: typeof global.scrollY === 'number' ? global.scrollY : 0,
        element: element,
        route: this.routeId
      };

      if (element && this._hover && (this._hover.el === element || (element.contains && element.contains(this._hover.el)) || (this._hover.el.contains && this._hover.el.contains(element)))) {
        this._hover.clicked = true;
      }

      pushCapped(this.clicks, click, this.cfg.maxClicks);
      this.lastInteraction = t;
      this.lastAction = t;
      this.lastActivity = t;
      this.lastPointerType = pointerType;

      if (disabled) this._recordBlockedAttempt(element, t, 'click-disabled');
      this._detectRage(click, t);
      if (trackable) this._scheduleClickResponse(click);
    }

    _snapshotState(element) {
      return {
        checked: typeof element.checked === 'boolean' ? element.checked : null,
        valueLength: typeof element.value === 'string' ? element.value.length : null,
        ariaExpanded: element.getAttribute ? element.getAttribute('aria-expanded') : null
      };
    }

    _shouldTrackResponse(element) {
      var tag = element.tagName.toLowerCase();
      if (tag === 'label') return false;
      if (tag === 'button' || tag === 'summary') return true;
      if (tag === 'input') {
        var type = (element.getAttribute('type') || 'text').toLowerCase();
        return ['submit', 'button', 'image', 'checkbox', 'radio'].indexOf(type) >= 0;
      }
      if (tag === 'a') return !!element.getAttribute('href');
      if (element.hasAttribute && element.hasAttribute('onclick')) return true;
      var role = element.getAttribute ? (element.getAttribute('role') || '') : '';
      if (['button', 'link', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'switch', 'checkbox', 'radio', 'option'].indexOf(role) >= 0) return true;

      try {
        var style = global.getComputedStyle(element);
        if (style && style.cursor === 'pointer') return true;
      } catch (error) {}
      return false;
    }

    _isNavigationExcluded(element) {
      if (!element || element.tagName.toLowerCase() !== 'a') return false;
      var href = element.getAttribute('href');
      if (!href) return true;
      var target = element.getAttribute('target');
      if (target && target !== '_self') return true;
      if (element.hasAttribute('download')) return true;
      return /^\s*(mailto:|tel:)/i.test(href);
    }

    _isNativePopupTarget(element) {
      var tag = element.tagName.toLowerCase();
      if (tag === 'select') return true;
      if (tag === 'input') {
        var type = (element.getAttribute('type') || 'text').toLowerCase();
        return ['file', 'color', 'date', 'datetime-local', 'month', 'week', 'time', 'range'].indexOf(type) >= 0;
      }
      return false;
    }

    _elementsAtPoint(x, y) {
      try {
        if (typeof document.elementsFromPoint === 'function') {
          return document.elementsFromPoint(x, y) || [];
        }
        if (typeof document.elementFromPoint === 'function') {
          var element = document.elementFromPoint(x, y);
          return element ? [element] : [];
        }
      } catch (error) {}
      return [];
    }

    _firstInteractive(stack) {
      if (!stack) return null;
      for (var i = 0; i < stack.length && i < 8; i++) {
        var node = stack[i];
        if (isOwnUI(node)) continue;
        var element = findInteractive(node);
        if (element && !isOwnUI(element)) return element;
      }
      return null;
    }

    _findNearbyInteractive(x, y) {
      var offsets = [
        [24, 0], [-24, 0], [0, 24], [0, -24],
        [32, 32], [-32, 32], [32, -32], [-32, -32]
      ];
      for (var i = 0; i < offsets.length; i++) {
        var px = x + offsets[i][0];
        var py = y + offsets[i][1];
        if (px < 0 || py < 0 || px > global.innerWidth || py > global.innerHeight) continue;
        var hit = this._firstInteractive(this._elementsAtPoint(px, py));
        if (hit) return hit;
      }
      return null;
    }

    _recordBlockedAttempt(element, t, type) {
      if (!element) return;
      var key = elementKey(element);
      var last = this._lastBlockedAttempt;
      if (last && last.key === key && t - last.t < 600) return;
      this._lastBlockedAttempt = { key: key, t: t };
      pushCapped(this.blockedAttempts, {
        t: t,
        targetKey: key,
        targetLabel: describeTarget(element).label,
        type: type
      }, 50);
    }

    _scheduleClickResponse(click) {
      var self = this;
      this._pendingClicks.push(click);
      if (this._pendingClicks.length > 60) {
        var oldest = this._pendingClicks[0];
        this._finalizeClick(oldest);
      }
      click._timer = this._setTimer(function () {
        self._finalizeClick(click);
      }, this.cfg.responseTimeoutMs);
    }

    _removePending(click) {
      if (!click) return;
      var index = this._pendingClicks.indexOf(click);
      if (index >= 0) this._pendingClicks.splice(index, 1);
      if (click._timer) {
        this._clearTimer(click._timer);
        click._timer = null;
      }
    }

    _markResponded(click, reason) {
      if (!click || click.response !== 'pending') return;
      click.response = reason;
      click.responseMs = now() - click.t;
      this._removePending(click);
    }

    _finalizeClick(click) {
      if (!click || click.response !== 'pending') return;
      this._removePending(click);

      if (document.hidden) {
        click.response = 'unknown';
        return;
      }
      if (click.hrefBefore !== global.location.href) {
        click.response = 'url';
        return;
      }
      if (click.element && !isConnected(click.element)) {
        click.response = 'removed';
        return;
      }
      if (click.stateBefore && click.element) {
        var state = this._snapshotState(click.element);
        if (
          state.checked !== click.stateBefore.checked ||
          state.valueLength !== click.stateBefore.valueLength ||
          state.ariaExpanded !== click.stateBefore.ariaExpanded
        ) {
          click.response = 'state';
          return;
        }
      }
      var active = document.activeElement;
      if (active && active !== click.activeBefore && isEditable(active) && now() - click.t < 700) {
        click.response = 'focus';
        return;
      }
      if (click.element && isDisabled(click.element)) {
        click.response = 'disabled';
        return;
      }
      if (typeof global.scrollY === 'number' && Math.abs(global.scrollY - click.scrollBefore) > 4) {
        click.response = 'scroll';
        return;
      }

      click.response = 'dead';
      click.responseMs = now() - click.t;
      pushCapped(this.deadClicks, {
        t: now(),
        targetKey: click.targetKey,
        targetLabel: click.targetLabel,
        x: click.x,
        y: click.y
      }, 80);
    }

    _detectRage(click, t) {
      if (click.element && isEditable(click.element)) return;
      var self = this;
      var recent = this.clicks.filter(function (item) { return t - item.t <= self.cfg.rageWindowMs; });
      var count = 0;
      for (var i = 0; i < recent.length; i++) {
        var item = recent[i];
        var sameTarget = click.targetKey && item.targetKey && click.targetKey === item.targetKey;
        var near = Math.hypot(item.x - click.x, item.y - click.y) <= this.cfg.rageDistance;
        if (sameTarget || near) count++;
      }

      if (count >= 3 && t - this._lastRageAt >= 700) {
        this._lastRageAt = t;
        click.rage = true;
        pushCapped(this.rageClicks, t, 30);
      }
    }

    _onInput(event) {
      var element = deepTarget(event);
      if (isOwnUI(element) || !isEditable(element)) return;

      var t = now();
      var field = this._fieldKey(element);
      var length = inputLength(element);
      var previous = this._lastInputLength[field];
      var action = 'input';
      if (typeof previous === 'number') {
        if (length < previous) action = 'delete';
        else if (length === previous) action = 'edit';
      }
      this._lastInputLength[field] = length;

      pushCapped(this.inputs, {
        t: t,
        length: length,
        field: field,
        action: action
      }, this.cfg.maxEvents);

      this.lastInteraction = t;
      this.lastAction = t;
      this.lastActivity = t;

      for (var i = 0; i < this._pendingClicks.length; i++) {
        var pending = this._pendingClicks[i];
        if (t - pending.t > 80 && pending.element && (pending.element === element || pending.element.contains(element))) {
          this._markResponded(pending, 'input');
          break;
        }
      }
    }

    _fieldKey(element) {
      if (!isElement(element)) return 'field';
      var key = element.id || element.getAttribute('name') || element.getAttribute('data-field');
      if (!key) key = elementKey(element);
      return String(key).slice(0, 80);
    }

    _onFocusIn(event) {
      var element = deepTarget(event);
      if (isOwnUI(element)) return;
      var t = now();
      this.lastActivity = t;
      if (isEditable(element)) this.lastInteraction = t;

      if (!isEditable(element)) return;
      for (var i = 0; i < this._pendingClicks.length; i++) {
        var pending = this._pendingClicks[i];
        if (pending.element && (pending.element.tagName.toLowerCase() === 'label' || pending.keyboard)) {
          this._markResponded(pending, 'focus');
          break;
        }
      }
    }

    _onInvalid(event) {
      var element = deepTarget(event);
      if (isOwnUI(element)) return;
      pushCapped(this.formErrors, {
        t: now(),
        targetKey: element ? elementKey(element) : '',
        field: this._fieldKey(element)
      }, 40);
      this.lastInteraction = now();
    }

    _onSubmit(event) {
      var form = deepTarget(event);
      if (isOwnUI(form)) return;
      var t = now();
      pushCapped(this.submits, {
        t: t,
        formKey: form ? elementKey(form) : ''
      }, 30);
      this.lastInteraction = t;
      this.lastAction = t;

      var self = this;
      this._setTimer(function () {
        self._scanSubtree(form || document.body, now(), 10);
      }, 250);
    }

    _onScroll(event) {
      var target = event ? event.target : null;
      if (isOwnUI(target)) return;

      var t = now();
      this.lastActivity = t;
      this.lastInteraction = t;
      this.lastAction = t;
      this._lastScrollTarget = target;

      if (t - this._lastScrollRecord < 100) {
        if (!this._scrollTimer) {
          var self = this;
          this._scrollTimer = this._setTimer(function () {
            self._scrollTimer = null;
            self._recordScroll(self._lastScrollTarget);
          }, 110);
        }
        return;
      }
      this._recordScroll(target);
    }

    _recordScroll(target) {
      if (!isBrowser) return;
      var t = now();
      this._lastScrollRecord = t;
      var doc = document.scrollingElement || document.documentElement;
      if (!doc) return;

      var isDocument = !isElement(target) || target === document || target === doc;
      var scroller = isDocument ? doc : target;
      if (!scroller) return;

      var scrollTop = isDocument
        ? (typeof global.scrollY === 'number' ? global.scrollY : doc.scrollTop)
        : scroller.scrollTop;
      var docHeight = isDocument ? doc.scrollHeight : scroller.scrollHeight;
      var viewHeight = isDocument ? global.innerHeight : scroller.clientHeight;
      var max = Math.max(0, docHeight - viewHeight);
      var depth = max > 0 ? clamp(scrollTop / max, 0, 1) : 0;
      var key = isDocument ? 'document' : elementKey(scroller);

      pushCapped(this.scrolls, {
        t: t,
        scrollTop: scrollTop,
        docHeight: docHeight,
        viewHeight: viewHeight,
        depth: depth,
        isDocument: isDocument,
        target: key
      }, 100);
    }

    _onVisibility() {
      if (document.hidden) {
        this._hiddenAt = now();
        return;
      }

      var t = now();
      if (this._hiddenAt) {
        var gap = Math.max(0, t - this._hiddenAt);
        this.hiddenDuration += gap;
        this._hiddenAt = 0;
        this.lastActivity = t;
        this.lastInteraction += gap;
        this.lastAction += gap;
        this.lastPointerMove = t;

        if (gap > 5000) {
          this.mousePath = [];
          this.touchPath = [];
          this._hover = null;
          if (typeof this._onResume === 'function') {
            try { this._onResume(gap); } catch (error) {}
          }
        }
      }
      this.lastActivity = t;
    }

    _pushTechError(type) {
      pushCapped(this.techErrors, { t: now(), type: type || 'runtime' }, 50);
    }

    _onError(event) {
      var target = event ? event.target : null;
      if (target && target !== global && isElement(target)) {
        var tag = target.tagName.toLowerCase();
        if (tag !== 'script' && tag !== 'link') return;
        if (this.cfg.collect.resourceErrors === false) return;

        var url = target.src || target.href || '';
        try {
          if (url && new URL(url, global.location.href).origin !== global.location.origin) return;
        } catch (error) {}
        this._pushTechError('resource');
        return;
      }
      this._pushTechError('runtime');
    }

    _setupPerformanceObserver() {
      if (typeof global.PerformanceObserver !== 'function') return;
      var self = this;
      try {
        this._longTaskObserver = new global.PerformanceObserver(function (list) {
          var entries = list.getEntries ? list.getEntries() : [];
          for (var i = 0; i < entries.length; i++) {
            if (entries[i].duration >= 250) {
              pushCapped(self.longTasks, {
                t: now(),
                duration: entries[i].duration
              }, 40);
            }
          }
        });
        this._longTaskObserver.observe({ entryTypes: ['longtask'] });
      } catch (error) {
        this._longTaskObserver = null;
      }
    }

    _setupRouteHooks() {
      if (!isBrowser || this.cfg.trackRoute === false) return;
      var self = this;

      if (global.history && typeof global.history.pushState === 'function') {
        ['pushState', 'replaceState'].forEach(function (method) {
          var original = global.history[method];
          if (typeof original !== 'function') return;
          var wrapped = function () {
            var result = original.apply(this, arguments);
            try { self._checkRoute(method); } catch (error) {}
            return result;
          };
          try {
            global.history[method] = wrapped;
            self._historyPatches.push({ method: method, original: original, wrapped: wrapped });
          } catch (error) {}
        });
      }

      this._on(global, 'popstate', function () { self._checkRoute('popstate'); }, { passive: true });
      this._on(global, 'hashchange', function () { self._checkRoute('hashchange'); }, { passive: true });
    }

    _checkRoute(source) {
      var next = '';
      try { next = global.location.href; } catch (error) { return; }
      if (!next || next === this.url) return;
      this._applyRoute(next, source);
    }

    _applyRoute(nextUrl) {
      var t = now();

      this._pendingClicks.slice().forEach(function (click) {
        click.response = 'unknown';
      });
      this._pendingClicks.forEach(function (click) {
        if (click._timer) clearTimeout(click._timer);
      });
      if (this._scrollTimer) {
        this._clearTimer(this._scrollTimer);
        this._scrollTimer = null;
      }
      if (this._blockerTimer) {
        this._clearTimer(this._blockerTimer);
        this._blockerTimer = null;
      }

      this.clicks = [];
      this.rageClicks = [];
      this.deadClicks = [];
      this.blockedAttempts = [];
      this.hesitations = [];
      this.mousePath = [];
      this.touchPath = [];
      this.scrolls = [];
      this.inputs = [];
      this.submits = [];
      this.formErrors = [];
      this.errors = [];
      this.techErrors = [];
      this.longTasks = [];
      this.sectionDwell = {};
      this._sectionCache = [];
      this._pendingClicks = [];
      this._hover = null;
      this._lastInputLength = Object.create(null);
      this._lastRageAt = 0;
      this._lastBlockedAttempt = null;
      this._lastBlockerKey = '';
      this._lastBlockerAt = 0;
      this._lastScrollTarget = null;
      this._lastMoveSample = 0;
      this._lastScrollRecord = 0;
      this._blockerQueue = [];

      this.url = nextUrl;
      this.routeStart = t;
      this.routeId += 1;
      this.routeChanges += 1;
      this.lastActivity = t;
      this.lastInteraction = t;
      this.lastAction = t;
      this.lastPointerMove = t;
      this._lastDwellTick = t;

      if (typeof this._routeHandler === 'function') {
        try { this._routeHandler(); } catch (error) {}
      }
    }

    _setupMutationObserver() {
      if (!isBrowser || typeof global.MutationObserver !== 'function' || !document.documentElement) return;
      var self = this;
      this._mutationObserver = new global.MutationObserver(function (records) {
        self._onMutations(records);
      });
      try {
        this._mutationObserver.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-busy', 'aria-expanded', 'aria-invalid', 'aria-disabled', 'aria-live', 'role'],
          characterData: true
        });
      } catch (error) {
        this._mutationObserver = null;
      }
    }

    _onMutations(records) {
      if (!records || !records.length) return;
      var t = now();

      if (this._pendingClicks.length) {
        var pending = this._pendingClicks.slice();
        for (var i = 0; i < records.length; i++) {
          var record = records[i];
          if (isOwnUI(record.target)) continue;
          for (var j = 0; j < pending.length; j++) {
            var click = pending[j];
            if (click.response === 'pending' && this._mutationAffectsClick(record, click)) {
              this._markResponded(click, 'dom');
            }
          }
        }
      }

      if (!this.cfg.collect.errors) return;

      for (var k = 0; k < records.length; k++) {
        var item = records[k];
        if (isOwnUI(item.target)) continue;

        if (item.type === 'childList') {
          for (var n = 0; n < item.addedNodes.length && n < 20; n++) {
            var node = item.addedNodes[n];
            this._queueBlocker(isElement(node) ? node : node.parentElement);
          }
        } else if (item.type === 'attributes') {
          var attrTarget = isElement(item.target) ? item.target : null;
          if (!attrTarget) continue;
          var importantAttr = item.attributeName === 'aria-invalid' || item.attributeName === 'aria-live' ||
            item.attributeName === 'role' || item.attributeName === 'hidden' ||
            item.attributeName === 'aria-busy' || item.attributeName === 'disabled';
          if (importantAttr || this._mightShowError(attrTarget)) this._queueBlocker(attrTarget);
        } else if (item.type === 'characterData') {
          var textParent = item.target && item.target.parentElement;
          if (textParent && this._mightShowError(textParent)) this._queueBlocker(textParent);
        }
      }
    }

    _mightShowError(element) {
      if (!isElement(element) || isOwnUI(element)) return false;
      if (matchesSelector(element, ERROR_SELECTOR)) return true;
      if (element.childElementCount > 60) return false;
      var text = compactText(element);
      return !!(text && (
        TECH_ERROR_RE.test(text) ||
        VALIDATION_ERROR_RE.test(text) ||
        EXTRA_VALIDATION_RE.test(text) ||
        NOT_FOUND_RE.test(text)
      ));
    }

    _mutationAffectsClick(record, click) {
      if (!record || !click || !click.element) return false;
      var element = click.element;
      var target = record.target;
      if (!target) return false;

      if (record.type === 'attributes') {
        if (target === element || (element.contains && element.contains(target))) return true;
        var attribute = record.attributeName;
        if (target === document.body || target === document.documentElement) return true;
        if (attribute === 'hidden' || attribute === 'disabled' || attribute === 'aria-busy' || attribute === 'aria-expanded' || attribute === 'aria-invalid') return true;
        var scope = closestScope(element);
        return !!(scope && (scope === target || (scope.contains && scope.contains(target))));
      }

      if (record.type === 'childList') {
        if (target === element || (element.contains && element.contains(target))) return true;

        var formScope = closestScope(element);
        if (formScope && (formScope === target || (formScope.contains && formScope.contains(target)))) return true;

        for (var i = 0; i < record.addedNodes.length && i < 10; i++) {
          var added = record.addedNodes[i];
          if (this._criticalMutationNode(added)) return true;
        }
        for (var r = 0; r < record.removedNodes.length && r < 10; r++) {
          if (this._criticalMutationNode(record.removedNodes[r])) return true;
        }
        if (target === document.body || target === document.documentElement) {
          for (var a = 0; a < record.addedNodes.length; a++) {
            if (this._visibleMutationNode(record.addedNodes[a])) return true;
          }
        }
        return false;
      }

      if (record.type === 'characterData') {
        var parent = target.parentElement;
        if (!parent) return false;
        if (element === parent || (element.contains && element.contains(parent))) return true;
        var charScope = closestScope(element);
        return !!(charScope && (charScope === parent || (charScope.contains && charScope.contains(parent))));
      }

      return false;
    }

    _visibleMutationNode(node) {
      if (!node) return false;
      if (node.nodeType === 3) return !!(node.textContent && node.textContent.trim());
      if (!isElement(node) || isOwnUI(node)) return false;
      var tag = node.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'template' || tag === 'br' || tag === 'meta' || tag === 'link') return false;
      return isVisible(node);
    }

    _criticalMutationNode(node) {
      if (!isElement(node) || isOwnUI(node)) return false;
      return matchesSelector(node, '[role="alert"], [role="dialog"], [role="status"], [aria-live], [aria-modal="true"], [class*="toast"], [class*="modal"], [class*="dialog"], [class*="error"]');
    }

    _queueBlocker(node) {
      if (!isElement(node) || isOwnUI(node)) return;
      if (node === document.body || node === document.documentElement) return;
      var tag = node.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'template' || tag === 'link' || tag === 'meta') return;
      pushCapped(this._blockerQueue, node, 160);
      if (!this._blockerTimer) {
        var self = this;
        this._blockerTimer = this._setTimer(function () {
          self._blockerTimer = null;
          self._flushBlockers();
        }, 250);
      }
    }

    _flushBlockers() {
      var batch = this._blockerQueue.splice(0, 30);
      for (var i = 0; i < batch.length; i++) this._inspectBlockerNode(batch[i], now());
      if (this._blockerQueue.length && !this._blockerTimer) {
        var self = this;
        this._blockerTimer = this._setTimer(function () {
          self._blockerTimer = null;
          self._flushBlockers();
        }, 250);
      }
    }

    _inspectBlockerNode(node, t) {
      var root = isElement(node) ? node : (node && node.parentElement);
      if (!root || isOwnUI(root)) return;

      var candidates = [];
      if (matchesSelector(root, ERROR_SELECTOR)) candidates.push(root);
      try {
        if (typeof root.querySelectorAll === 'function') {
          var nested = root.querySelectorAll(ERROR_SELECTOR);
          for (var i = 0; i < nested.length && i < 12; i++) candidates.push(nested[i]);
        }
      } catch (error) {}

      for (var c = 0; c < candidates.length; c++) {
        this._recordBlockerFromElement(candidates[c], t);
      }
    }

    _scanSubtree(root, t, limit) {
      if (!root) return;
      var max = limit || 10;
      var candidates = [];
      if (isElement(root) && matchesSelector(root, ERROR_SELECTOR)) candidates.push(root);
      try {
        if (typeof root.querySelectorAll === 'function') {
          var nested = root.querySelectorAll(ERROR_SELECTOR);
          for (var i = 0; i < nested.length && i < max; i++) candidates.push(nested[i]);
        }
      } catch (error) {}
      for (var c = 0; c < candidates.length; c++) this._recordBlockerFromElement(candidates[c], t);
    }

    _recordBlockerFromElement(element, t) {
      if (!isElement(element) || isOwnUI(element) || !isVisible(element)) return;

      var ariaInvalid = element.getAttribute && element.getAttribute('aria-invalid') === 'true';
      var role = element.getAttribute ? (element.getAttribute('role') || '') : '';
      var text = compactText(element);
      if (!text && !ariaInvalid) return;
      if (text && NO_ERROR_RE.test(text)) return;
      if (text && SUCCESS_RE.test(text) && !SUCCESS_NEGATION_RE.test(text) && !ariaInvalid) return;

      var kind = '';
      if (ariaInvalid) kind = 'validation';
      if (text && TECH_ERROR_RE.test(text)) kind = 'technical';
      else if (text && (VALIDATION_ERROR_RE.test(text) || EXTRA_VALIDATION_RE.test(text))) kind = 'validation';
      else if (text && NOT_FOUND_RE.test(text)) kind = 'not-found';
      else if (!kind && (role === 'alert' || (element.getAttribute && element.getAttribute('aria-live') === 'assertive'))) kind = 'alert';
      if (!kind) return;

      var key = kind + '|' + text.toLowerCase();
      if (key === this._lastBlockerKey && t - this._lastBlockerAt < 4000) return;
      this._lastBlockerKey = key;
      this._lastBlockerAt = t;

      pushCapped(this.errors, {
        t: t,
        kind: kind,
        text: text.slice(0, 120)
      }, 40);
    }

    _startSectionTimer() {
      var self = this;
      if (this._dwellTimer) clearInterval(this._dwellTimer);
      this._sectionCache = this._sections.map(function (section) {
        return { selector: section.selector, label: section.label, el: null };
      });
      this._lastDwellTick = now();
      this._dwellTimer = setInterval(function () {
        self._tickSections();
      }, 1000);
    }

    _tickSections() {
      if (document.hidden || !this._sections.length) return;
      var t = now();
      var delta = clamp((t - this._lastDwellTick) / 1000, 0.2, 2);
      this._lastDwellTick = t;

      for (var i = 0; i < this._sectionCache.length; i++) {
        var cache = this._sectionCache[i];
        if (!cache.el || !isConnected(cache.el)) {
          try { cache.el = document.querySelector(cache.selector); } catch (error) { cache.el = null; }
        }
        if (!cache.el || !isVisible(cache.el)) continue;
        var rect = cache.el.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < global.innerHeight) {
          this.sectionDwell[cache.label] = (this.sectionDwell[cache.label] || 0) + delta;
        }
      }
    }

    setSections(list) {
      this._sections = normalizeSections(list);
      this._sectionCache = [];
      if (this._dwellTimer) {
        clearInterval(this._dwellTimer);
        this._dwellTimer = null;
      }
      if (this._bound && this._sections.length) this._startSectionTimer();
      return this;
    }

    destroy() {
      this._handlers.forEach(function (item) {
        try { item.target.removeEventListener(item.type, item.handler, item.options); } catch (error) {}
      });
      this._handlers = [];

      Array.from(this._timers).forEach(function (id) { clearTimeout(id); });
      this._timers.clear();

      this._historyPatches.forEach(function (patch) {
        try {
          if (global.history && global.history[patch.method] === patch.wrapped) {
            global.history[patch.method] = patch.original;
          }
        } catch (error) {}
      });
      this._historyPatches = [];

      if (this._mutationObserver) this._mutationObserver.disconnect();
      this._mutationObserver = null;

      if (this._longTaskObserver) {
        try { this._longTaskObserver.disconnect(); } catch (error) {}
      }
      this._longTaskObserver = null;

      if (this._dwellTimer) clearInterval(this._dwellTimer);
      this._dwellTimer = null;
      this._bound = false;
      this._hover = null;
      this._blockerQueue = [];
      this._pendingClicks = [];
    }
  }

  class Extractor {
    constructor(collector, config) {
      this.c = collector;
      this.cfg = config;
    }

    extract(windowMs) {
      var c = this.c;
      var end = now();
      var routeAgeMs = Math.max(0, end - c.routeStart);
      var windowLength = clamp(toNumber(windowMs, this.cfg.windowMs), 2000, 60000);
      var start = end - windowLength;
      var effectiveMs = Math.max(1000, Math.min(windowLength, routeAgeMs || windowLength));
      var effectiveSec = effectiveMs / 1000;

      var mousePath = c.mousePath.filter(function (point) { return point.t >= start; });
      var touchPath = c.touchPath.filter(function (point) { return point.t >= start; });
      var clicks = c.clicks.filter(function (click) { return click.t >= start; });
      var rage = c.rageClicks.filter(function (t) { return t >= start; });
      var dead = c.deadClicks.filter(function (click) { return click.t >= start; });
      var blockedAttempts = c.blockedAttempts.filter(function (attempt) { return attempt.t >= start; });
      var hesitations = c.hesitations.filter(function (item) { return item.t >= start; });
      var inputs = c.inputs.filter(function (item) { return item.t >= start; });
      var submits = c.submits.filter(function (item) { return item.t >= start; });
      var invalidEvents = c.formErrors.filter(function (item) { return item.t >= start; });
      var errors = c.errors.filter(function (item) { return item.t >= start; });
      var techErrors = c.techErrors.filter(function (item) { return item.t >= start; });
      var longTasks = c.longTasks.filter(function (item) { return item.t >= start; });
      var scrolls = c.scrolls.filter(function (item) { return item.t >= start; });

      var trajectory = this._analyzeTrajectory(mousePath);
      var controls = clicks.filter(function (click) { return click.interactive; });
      var clickCount = clicks.length;
      var controlClicks = controls.length;
      var deadCount = dead.length;
      var trackedClicks = clicks.filter(function (click) { return click.tracked; }).length;
      var clickRate = clickCount / effectiveSec;
      var controlClickRate = controlClicks / effectiveSec;
      var clickDispersion = this._dispersion(clicks);
      var repeatClickRatio = this._repeatClickRatio(clicks);
      var rapidTargetSwitches = this._rapidTargetSwitches(clicks);
      var coveredClicks = clicks.filter(function (click) { return click.covered; }).length;
      var nearMissClicks = clicks.filter(function (click) { return click.nearMiss; }).length;
      var misclicks = clicks.filter(function (click) { return click.misclick; }).length;
      var scrollStats = this._scrollStats(scrolls, c.scrolls);
      var errorStats = this._errorStats(errors, techErrors, end);
      var pending = c._pendingClicks;
      var waitingSec = 0;
      for (var p = 0; p < pending.length; p++) {
        waitingSec = Math.max(waitingSec, (end - pending[p].t) / 1000);
      }

      var idleSec = (end - c.lastInteraction) / 1000;
      var pointerIdleSec = (end - c.lastPointerMove) / 1000;
      var sessionSec = (end - c.startTime) / 1000;
      var validationSignals = errorStats.validation + invalidEvents.length;
      var maxLongTask = 0;
      for (var l = 0; l < longTasks.length; l++) {
        maxLongTask = Math.max(maxLongTask, longTasks[l].duration);
      }

      return {
        speed: trajectory.speed,
        tortuosity: trajectory.tortuosity,
        directionChanges: trajectory.directionChanges,
        jitter: trajectory.jitter,
        curvature: trajectory.curvature,
        reversals: trajectory.reversals,
        chaosScore: trajectory.chaosScore,
        pathLength: trajectory.pathLength,
        pathEfficiency: trajectory.pathEfficiency,
        stillRatio: trajectory.stillRatio,
        mouseSamples: trajectory.samples,
        touchSamples: touchPath.length,
        pointerSamples: trajectory.samples + touchPath.length,

        clickRate: clickRate,
        controlClickRate: controlClickRate,
        clickDispersion: clickDispersion,
        clickCount: clickCount,
        controlClicks: controlClicks,
        distinctControlTargets: this._distinctTargets(controls),
        repeatClickRatio: repeatClickRatio,
        rapidTargetSwitches: rapidTargetSwitches,
        misclickRate: clickCount ? misclicks / clickCount : 0,
        misclicks: misclicks,
        coveredClicks: coveredClicks,
        nearMissClicks: nearMissClicks,
        rageClicks: rage.length,
        deadClicks: deadCount,
        deadClickRate: trackedClicks ? deadCount / trackedClicks : 0,
        disabledAttempts: blockedAttempts.length,
        hoverHesitations: hesitations.length,
        waitingSec: waitingSec,
        unresolvedClicks: pending.length,

        inputActivity: inputs.length,
        editChurn: this._editChurn(inputs),
        submitCount: submits.length,
        invalidEvents: invalidEvents.length,
        validationSignals: validationSignals,

        scrollDepth: scrollStats.scrollDepth,
        maxScrollDepth: scrollStats.maxScrollDepth,
        scrollBackForth: scrollStats.scrollBackForth,
        scrollReversals: scrollStats.scrollReversals,
        bottomHits: scrollStats.bottomHits,
        scrollEventCount: scrollStats.scrollCount,

        idleSec: idleSec,
        pointerIdleSec: pointerIdleSec,
        interactionTimedOut: idleSec * 1000 >= this.cfg.interactionTimeoutMs,
        sessionSec: sessionSec,
        routeAgeSec: routeAgeMs / 1000,
        routeChanges: c.routeChanges,
        hiddenSec: c.hiddenDuration / 1000,
        offline: (typeof navigator !== 'undefined' && navigator.onLine === false) || c._offline === true,
        modalOpen: this._modalOpen(),

        errorSignals: errors.length,
        validationErrors: errorStats.validation,
        technicalErrors: errorStats.technical,
        notFoundErrors: errorStats.notFound,
        alertErrors: errorStats.alert,
        runtimeErrors: errorStats.runtime,
        resourceErrors: errorStats.resource,
        errorAgeSec: errorStats.age,
        lastErrorKind: errorStats.lastKind,
        longTaskCount: longTasks.length,
        maxLongTask: maxLongTask,

        inputMode: c.lastPointerType || 'unknown',
        sectionDwell: Object.assign({}, c.sectionDwell)
      };
    }

    _analyzeTrajectory(points) {
      var result = {
        speed: 0,
        tortuosity: 1,
        directionChanges: 0,
        jitter: 0,
        curvature: 0,
        reversals: 0,
        chaosScore: 0,
        pathLength: 0,
        pathEfficiency: 0,
        stillRatio: 0,
        samples: points ? points.length : 0
      };
      if (!points || points.length < 2) return result;

      var runs = [];
      var run = [];
      var previous = null;

      for (var i = 0; i < points.length; i++) {
        var point = points[i];
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.t)) continue;
        if (!previous) {
          run = [point];
          previous = point;
          continue;
        }
        var gap = (point.t - previous.t) / 1000;
        if (gap <= 0 || gap > 1.5) {
          if (run.length > 1) runs.push(run);
          run = [point];
          previous = point;
          continue;
        }
        run.push(point);
        previous = point;
      }
      if (run.length > 1) runs.push(run);
      if (!runs.length) return result;

      var angles = [];
      var speeds = [];
      var pathLength = 0;
      var activeTime = 0;
      var stillTime = 0;
      var segmentCount = 0;
      var firstPoint = null;
      var lastPoint = null;

      for (var r = 0; r < runs.length; r++) {
        var currentRun = runs[r];
        if (!firstPoint) firstPoint = currentRun[0];
        lastPoint = currentRun[currentRun.length - 1];
        var previousSegment = null;

        for (var j = 1; j < currentRun.length; j++) {
          var from = currentRun[j - 1];
          var to = currentRun[j];
          var dt = (to.t - from.t) / 1000;
          if (!(dt > 0)) continue;

          var dx = to.x - from.x;
          var dy = to.y - from.y;
          var length = Math.hypot(dx, dy);
          if (!Number.isFinite(length) || length < 0.75) continue;

          var speed = length / dt;
          if (speed > 12000) {
            previousSegment = null;
            continue;
          }

          pathLength += length;
          activeTime += dt;
          segmentCount += 1;
          speeds.push(speed);
          if (speed < 8) stillTime += dt;

          if (previousSegment) {
            var dot = (previousSegment.dx * dx + previousSegment.dy * dy) / (previousSegment.length * length);
            var angle = Math.acos(clamp(dot, -1, 1));
            angles.push(angle);
          }
          previousSegment = { dx: dx, dy: dy, length: length };
        }
      }

      if (!segmentCount || !firstPoint || !lastPoint) return result;

      var straight = Math.hypot(lastPoint.x - firstPoint.x, lastPoint.y - firstPoint.y);
      result.pathLength = pathLength;
      result.speed = activeTime > 0 ? pathLength / activeTime : 0;
      result.stillRatio = activeTime > 0 ? stillTime / activeTime : 0;
      result.pathEfficiency = pathLength > 0 ? clamp(straight / pathLength, 0, 1) : 0;
      if (pathLength < 40) result.tortuosity = 1;
      else if (straight < 8) result.tortuosity = Math.min(8, pathLength / 40);
      else result.tortuosity = clamp(pathLength / straight, 1, 12);

      var directionChanges = 0;
      var reversals = 0;
      for (var a = 0; a < angles.length; a++) {
        if (angles[a] > Math.PI / 3) directionChanges++;
        if (angles[a] > Math.PI * 0.72) reversals++;
      }
      result.directionChanges = directionChanges;
      result.reversals = reversals;
      result.curvature = angles.length
        ? angles.reduce(function (sum, value) { return sum + value; }, 0) / angles.length
        : 0;

      if (speeds.length >= 3) {
        var mean = speeds.reduce(function (sum, value) { return sum + value; }, 0) / speeds.length;
        if (mean > 0) {
          var variance = speeds.reduce(function (sum, value) { return sum + Math.pow(value - mean, 2); }, 0) / speeds.length;
          result.jitter = Math.sqrt(variance) / mean;
        }
      }

      if (pathLength >= 180 && segmentCount >= 5) {
        var cTort = clamp((result.tortuosity - 1.4) / 3.2, 0, 1);
        var cDir = clamp(directionChanges / Math.max(5, angles.length * 0.35), 0, 1);
        var cJit = clamp((result.jitter - 0.35) / 1.6, 0, 1);
        var cCurv = clamp((result.curvature - 0.1) / 1.2, 0, 1);
        var cRev = clamp(reversals / Math.max(2, angles.length * 0.16), 0, 1);
        result.chaosScore = clamp(
          cTort * 0.28 + cDir * 0.27 + cJit * 0.18 + cCurv * 0.12 + cRev * 0.15,
          0, 1
        );
      }

      return result;
    }

    _dispersion(clicks) {
      if (!clicks || clicks.length < 2) return 0;
      var sumX = 0;
      var sumY = 0;
      for (var i = 0; i < clicks.length; i++) {
        sumX += clicks[i].x;
        sumY += clicks[i].y;
      }
      var centerX = sumX / clicks.length;
      var centerY = sumY / clicks.length;
      var distance = 0;
      for (var j = 0; j < clicks.length; j++) {
        distance += Math.hypot(clicks[j].x - centerX, clicks[j].y - centerY);
      }
      return distance / clicks.length;
    }

    _repeatClickRatio(clicks) {
      if (!clicks || clicks.length < 2) return 0;
      var comparisons = 0;
      var repeats = 0;
      for (var i = 1; i < clicks.length; i++) {
        var previous = clicks[i - 1];
        var current = clicks[i];
        if (current.t - previous.t > 1500) continue;
        comparisons++;
        var sameTarget = current.targetKey && previous.targetKey && current.targetKey === previous.targetKey;
        var near = Math.hypot(current.x - previous.x, current.y - previous.y) <= 30;
        if (sameTarget || near) repeats++;
      }
      return comparisons ? repeats / comparisons : 0;
    }

    _rapidTargetSwitches(clicks) {
      if (!clicks || clicks.length < 2) return 0;
      var switches = 0;
      for (var i = 1; i < clicks.length; i++) {
        var previous = clicks[i - 1];
        var current = clicks[i];
        if (current.t - previous.t > 1500) continue;
        if (!previous.interactive || !current.interactive) continue;
        if (previous.targetKey && current.targetKey && previous.targetKey !== current.targetKey) switches++;
      }
      return switches;
    }

    _distinctTargets(controls) {
      if (!controls || !controls.length) return 0;
      var seen = Object.create(null);
      var count = 0;
      for (var i = 0; i < controls.length; i++) {
        var key = controls[i].targetKey;
        if (!key) continue;
        if (!seen[key]) {
          seen[key] = true;
          count++;
        }
      }
      return count;
    }

    _editChurn(inputs) {
      if (!inputs || inputs.length < 3) return 0;
      var deletions = 0;
      var clears = 0;
      for (var i = 1; i < inputs.length; i++) {
        if (inputs[i].length < inputs[i - 1].length) {
          deletions++;
          if (inputs[i - 1].length > 0 && inputs[i].length === 0) clears++;
        }
      }
      return clamp((deletions + clears) / Math.max(1, inputs.length - 1), 0, 1);
    }

    _scrollStats(scrolls, allScrolls) {
      var result = {
        scrollCount: scrolls ? scrolls.length : 0,
        scrollReversals: 0,
        scrollBackForth: false,
        bottomHits: 0,
        scrollDepth: 0,
        maxScrollDepth: 0
      };

      var points = (scrolls || []).slice().sort(function (a, b) { return a.t - b.t; });
      var lastDirection = 0;
      var lastTarget = null;

      for (var i = 0; i < points.length; i++) {
        var point = points[i];
        result.maxScrollDepth = Math.max(result.maxScrollDepth, point.depth || 0);
        if (i === 0) continue;

        var previous = points[i - 1];
        if (point.target !== previous.target) {
          lastDirection = 0;
          lastTarget = point.target;
          continue;
        }
        lastTarget = point.target;
        var delta = point.scrollTop - previous.scrollTop;
        if (Math.abs(delta) < 12) continue;
        var direction = delta > 0 ? 1 : -1;
        if (lastDirection && direction !== lastDirection) result.scrollReversals++;
        lastDirection = direction;
        if ((point.depth || 0) >= 0.92 && (previous.depth || 0) < 0.85) result.bottomHits++;
      }

      result.scrollBackForth = result.scrollReversals >= 2;
      var lastAll = allScrolls && allScrolls.length ? allScrolls[allScrolls.length - 1] : null;
      result.scrollDepth = lastAll ? lastAll.depth || 0 : 0;
      return result;
    }

    _errorStats(errors, techErrors, end) {
      var result = {
        validation: 0,
        technical: 0,
        notFound: 0,
        alert: 0,
        runtime: 0,
        resource: 0,
        age: 999,
        lastKind: ''
      };
      var latest = 0;

      for (var i = 0; i < errors.length; i++) {
        var error = errors[i];
        if (error.kind === 'validation') result.validation++;
        else if (error.kind === 'technical') result.technical++;
        else if (error.kind === 'not-found') result.notFound++;
        else result.alert++;
        if (error.t > latest) {
          latest = error.t;
          result.lastKind = error.kind;
        }
      }

      for (var j = 0; j < techErrors.length; j++) {
        var tech = techErrors[j];
        if (tech.type === 'resource') result.resource++;
        else result.runtime++;
        if (tech.t > latest) {
          latest = tech.t;
          result.lastKind = tech.type;
        }
      }

      if (latest) result.age = Math.max(0, (end - latest) / 1000);
      return result;
    }

    _modalOpen() {
      if (!isBrowser) return false;
      try {
        var nodes = document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"], [aria-modal="true"]');
        for (var i = 0; i < nodes.length && i < 5; i++) {
          if (isVisible(nodes[i])) return true;
        }
      } catch (error) {}
      return false;
    }
  }

  class StateEngine {
    constructor(extractor, config) {
      this.ex = extractor;
      this.cfg = config;
      this.ema = {};
      this.rawScores = {};
      this.initialized = false;
      this.active = null;
      this.candidate = null;
      this.streak = 0;
      this.resolveStreak = 0;
      this.activeSince = 0;
      this.episodeId = 0;
      this.lastEnd = {};
      this.reset();
    }

    reset() {
      var self = this;
      this.ema = {};
      this.rawScores = {};
      PROBLEM_STATES.concat(['engaged']).forEach(function (state) { self.ema[state] = 0; });
      this.initialized = false;
      this.active = null;
      this.candidate = null;
      this.streak = 0;
      this.resolveStreak = 0;
      this.activeSince = 0;
    }

    evaluate(windowMs) {
      var feature = this.ex.extract(windowMs);
      var built = this._buildScores(feature);
      var raw = built.scores;
      var reasons = built.reasons;
      var t = now();

      if (!this.initialized) {
        var self = this;
        PROBLEM_STATES.concat(['engaged']).forEach(function (state) { self.ema[state] = raw[state] || 0; });
        this.initialized = true;
      } else {
        var keys = PROBLEM_STATES.concat(['engaged']);
        for (var i = 0; i < keys.length; i++) {
          var key = keys[i];
          this.ema[key] = this.ema[key] * 0.62 + (raw[key] || 0) * 0.38;
        }
      }

      var ready = feature.sessionSec * 1000 >= this.cfg.warmupMs &&
        feature.routeAgeSec * 1000 >= this.cfg.routeWarmupMs;

      var topState = 'neutral';
      var topScore = 0;
      if (ready) {
        for (var s = 0; s < PROBLEM_STATES.length; s++) {
          var state = PROBLEM_STATES[s];
          if (this.ema[state] > topScore) {
            topScore = this.ema[state];
            topState = state;
          }
        }
        if (topScore < this.cfg.triggerScore) topState = 'neutral';
      }

      var newEpisode = false;
      var ended = false;

      if (!ready) {
        this.candidate = null;
        this.streak = 0;
        this.resolveStreak = 0;
        if (this.active) {
          this._deactivate(t);
          ended = true;
        }
      } else {
        if (topState !== 'neutral') {
          if (topState === this.candidate) this.streak++;
          else {
            this.candidate = topState;
            this.streak = 1;
          }
        } else {
          this.candidate = null;
          this.streak = 0;
        }

        if (this.active) {
          if ((this.ema[this.active] || 0) < this.cfg.exitScore) {
            this.resolveStreak++;
            if (this.resolveStreak >= this.cfg.resolveAfter) {
              this._deactivate(t);
              ended = true;
            }
          } else {
            this.resolveStreak = 0;
          }
        } else {
          this.resolveStreak = 0;
        }

        if (this.active && this.candidate && this.candidate !== this.active && this.streak >= this.cfg.triggerAfter) {
          this._deactivate(t);
          this._activate(this.candidate, t);
          newEpisode = true;
        } else if (!this.active && this.candidate && this.streak >= this.cfg.triggerAfter) {
          var lastEnd = this.lastEnd[this.candidate] || 0;
          if (t - lastEnd >= this.cfg.cooldownMs) {
            this._activate(this.candidate, t);
            newEpisode = true;
          }
        }
      }

      var dominant = this.active || 'neutral';
      var confidence = this.active ? (this.ema[this.active] || 0) : topScore;
      var activeReasons = this.active
        ? reasons.filter(function (reason) { return reason.state === this.active; }, this)
        : [];

      return {
        version: VERSION,
        features: feature,
        scores: Object.assign({}, this.ema),
        rawScores: raw,
        dominant: dominant,
        activeState: this.active,
        candidateState: topState === 'neutral' ? null : topState,
        confidence: clamp(confidence, 0, 1),
        triggered: !!this.active,
        newEpisode: newEpisode,
        justEnded: ended,
        episodeId: this.episodeId,
        activeSinceSec: this.activeSince ? (t - this.activeSince) / 1000 : 0,
        warmingUp: !ready,
        reasons: reasons,
        activeReasons: activeReasons,
        timestamp: t
      };
    }

    _activate(state, t) {
      this.active = state;
      this.activeSince = t;
      this.episodeId += 1;
      this.resolveStreak = 0;
      this.streak = 0;
    }

    _deactivate(t) {
      if (this.active) this.lastEnd[this.active] = t;
      this.active = null;
      this.activeSince = 0;
      this.resolveStreak = 0;
    }

    _buildScores(feature) {
      var f = feature;
      var raw = { confusion: 0, frustration: 0, lost: 0, blocked: 0, engaged: 0 };
      var reasons = [];
      var add = function (state, weight, id, detail) {
        if (!weight || weight <= 0) return;
        raw[state] += weight;
        reasons.push({ state: state, weight: weight, id: id, detail: detail });
      };

      var mouseEvidence = f.pathLength >= 180 && f.mouseSamples >= 5;
      if (mouseEvidence) {
        if (f.chaosScore >= 0.62) {
          add('confusion', 2.8, 'chaotic-mouse', '鼠标轨迹反复折返、抖动明显，可能找不到目标');
        } else if (f.chaosScore >= 0.45) {
          add('confusion', 1.4, 'uneasy-mouse', '鼠标路径出现较多犹豫和转向');
        }
        if (f.tortuosity >= 2.6 && f.speed > 0 && f.speed < 160) {
          add('confusion', 1.0, 'slow-meander', '移动缓慢且路径绕行，可能正在寻找入口');
        }
        if (f.jitter >= 1.25) {
          add('confusion', 0.7, 'mouse-jitter', '指针抖动明显');
        }
      }

      if (f.hoverHesitations >= 2) {
        add('confusion', 1.4, 'hover-hesitation', '在多个控件上停留后离开，可能不确定该点哪里');
      } else if (f.hoverHesitations >= 1) {
        add('confusion', 0.5, 'hover-hesitation-one', '在控件上犹豫后没有点击');
      }

      if (f.editChurn >= 0.45 && f.inputActivity >= 4) {
        add('confusion', 1.8, 'input-churn', '反复删除/修改输入内容，可能不理解填写要求');
      }
      if (f.misclickRate >= 0.5 && f.clickCount >= 4) {
        add('confusion', 1.1, 'background-clicks', '较多点击落在非交互区域，可能点偏或找不到控件');
      }
      if (f.coveredClicks >= 2) {
        add('confusion', 0.9, 'covered-clicks', '点击被上层元素接收，目标可能被遮挡');
      }
      if (f.clickDispersion >= 260 && f.clickCount >= 4 && f.controlClickRate < 0.35) {
        add('confusion', 0.8, 'scattered-clicks', '点击位置分散，操作目标不明确');
      }

      if (f.rageClicks > 0) {
        add('frustration', 3.2 + Math.min(1.2, (f.rageClicks - 1) * 0.5), 'rage-click', '短时间内连续点击同一位置/控件');
      }
      if (f.controlClickRate >= 1.2) {
        add('frustration', 1.8, 'fast-control-clicks', '控件点击频率过高');
      } else if (f.controlClickRate >= 0.8) {
        add('frustration', 0.7, 'elevated-control-clicks', '控件点击节奏偏快');
      }
      if (f.repeatClickRatio >= 0.5 && f.clickCount >= 4) {
        add('frustration', 1.4, 'repeated-clicks', '反复点击相近位置');
      }
      if (f.deadClicks > 0) {
        add('frustration', 1.2 + Math.min(1.2, (f.deadClicks - 1) * 0.3), 'dead-clicks', '点击控件后页面没有可感知响应');
      }
      if (f.rapidTargetSwitches >= 3) {
        add('frustration', 0.9, 'rapid-switches', '在多个控件之间快速切换点击');
      }
      if (f.scrollReversals >= 3) {
        add('frustration', 0.7, 'scroll-thrash', '反复上下滚动寻找内容');
      }
      if (f.speed >= 1500 && f.directionChanges >= 8) {
        add('frustration', 0.6, 'erratic-fast-mouse', '快速且方向多变的指针移动');
      }
      if (f.disabledAttempts > 0) {
        add('frustration', 0.8, 'disabled-attempt', '尝试操作不可用控件');
      }

      if (f.offline) {
        add('blocked', 4.0, 'offline', '当前处于离线状态');
      }
      if (f.runtimeErrors > 0) {
        add('blocked', 2.2 + Math.min(1.4, (f.runtimeErrors - 1) * 0.25), 'runtime-error', '页面脚本出现异常');
      }
      if (f.technicalErrors > 0) {
        add('blocked', 2.6, 'technical-error', '页面显示了服务/网络/加载失败提示');
      }
      if (f.validationSignals > 0) {
        add('blocked', 1.5, 'validation', '表单校验未通过');
        if (f.submitCount > 0) add('blocked', 1.1, 'validation-submit', '提交后出现校验错误');
        if (f.submitCount >= 2) add('blocked', 1.0, 'validation-retry', '多次提交仍未通过校验');
      }
      if (f.deadClicks >= 2) {
        add('blocked', 2.6, 'dead-clicks-blocked', '多次点击控件都没有响应');
      } else if (f.deadClicks === 1) {
        add('blocked', 0.8, 'dead-click-blocked', '点击控件后没有响应');
      }
      if (f.disabledAttempts >= 1) {
        add('blocked', 1.4, 'disabled-blocked', '目标控件处于禁用状态');
        if (f.disabledAttempts >= 2) add('blocked', 0.7, 'disabled-repeat', '反复尝试不可用控件');
        if (f.disabledAttempts >= 4) add('blocked', 0.6, 'disabled-many', '多次尝试仍无法操作');
      }
      if (f.coveredClicks >= 2) {
        add('blocked', 1.1, 'covered-blocked', '点击目标被其他元素遮挡');
      }
      if (f.maxLongTask >= 1000) {
        add('blocked', 1.1, 'long-task', '页面出现明显卡顿');
      } else if (f.longTaskCount >= 3) {
        add('blocked', 0.7, 'long-tasks', '页面多次卡顿');
      }
      if (f.notFoundErrors > 0 && (f.inputActivity > 0 || f.submitCount > 0)) {
        add('blocked', 1.2, 'no-result', '提交/搜索后没有找到结果');
      }
      if (f.alertErrors > 0 && f.errorSignals > 0) {
        add('blocked', 0.5, 'alert-error', '页面出现错误提示');
      }

      if (f.scrollBackForth && f.controlClicks <= 2) {
        add('lost', 2.6, 'scroll-back-forth', '反复上下滚动，可能找不到下一步');
      }
      if (f.bottomHits >= 2 && f.controlClicks === 0) {
        add('lost', 2.0, 'bottom-hit', '多次到达页面底部但没有找到操作入口');
      }
      if (f.interactionTimedOut && (f.clickCount > 0 || f.inputActivity > 0 || f.submitCount > 0) && f.pointerIdleSec > 3) {
        add('lost', 1.7, 'interaction-timeout', '操作后长时间没有继续交互');
      }
      if (f.interactionTimedOut && f.idleSec * 1000 >= this.cfg.interactionTimeoutMs * 2 && f.pointerIdleSec > 3) {
        add('lost', 1.0, 'long-interaction-timeout', '长时间停在同一页面');
      }
      if (f.scrollDepth >= 0.92 && f.controlClicks === 0 && f.scrollEventCount > 0) {
        add('lost', 0.8, 'scroll-dead-end', '已滚动到页面底部但没有明确操作');
      }
      if (f.notFoundErrors > 0) {
        add('lost', 0.8, 'no-result-lost', '页面提示没有结果');
      }

      var engagement = 0;
      if (f.inputActivity > 0) engagement += 2;
      if (f.controlClicks > 0) engagement += 2;
      if (f.scrollEventCount > 0) engagement += 1;
      if (f.pathLength > 200) engagement += 0.8;
      if (f.idleSec < 2) engagement += 0.5;
      raw.engaged = 1 - Math.exp(-engagement / 4);

      var scores = {};
      PROBLEM_STATES.forEach(function (state) {
        scores[state] = 1 - Math.exp(-raw[state] / 3);
      });
      scores.engaged = raw.engaged;

      return { scores: scores, reasons: reasons };
    }
  }

  function formatDiagnostics(result) {
    if (!result) return '';
    var f = result.features || {};
    var scores = result.scores || {};
    var pct = function (value) {
      return (clamp(toNumber(value, 0), 0, 1) * 100).toFixed(0) + '%';
    };
    var num = function (value, digits) {
      return toNumber(value, 0).toFixed(digits);
    };
    var lines = [
      'UserSense v' + VERSION,
      '状态: ' + (STATE_LABELS[result.dominant] || result.dominant) + ' (' + pct(result.confidence) + ')',
      '候选: ' + (result.candidateState ? (STATE_LABELS[result.candidateState] || result.candidateState) : '无'),
      '触发: ' + (result.triggered ? '是' : '否') + (result.newEpisode ? '（新）' : ''),
      '预热中: ' + (result.warmingUp ? '是' : '否'),
      '--- 轨迹 ---',
      '速度: ' + num(f.speed).replace(/\.0$/, '') + ' px/s',
      '路径: ' + num(f.pathLength).replace(/\.0$/, '') + ' px / ' + (f.mouseSamples || 0) + ' 点',
      '曲折度: ' + num(f.tortuosity, 2),
      '方向突变: ' + (f.directionChanges || 0),
      '反向: ' + (f.reversals || 0),
      '抖动: ' + num(f.jitter, 2),
      '紊乱度: ' + pct(f.chaosScore),
      '--- 交互 ---',
      '点击率: ' + num(f.clickRate, 2) + '/s',
      '控件点击率: ' + num(f.controlClickRate, 2) + '/s',
      '点击离散: ' + num(f.clickDispersion).replace(/\.0$/, ''),
      '暴击: ' + (f.rageClicks || 0),
      '无响应点击: ' + (f.deadClicks || 0),
      '禁用尝试: ' + (f.disabledAttempts || 0),
      '犹豫: ' + (f.hoverHesitations || 0),
      '输入: ' + (f.inputActivity || 0),
      '删除比: ' + num(f.editChurn, 2),
      '滚动: ' + pct(f.scrollDepth) + ' / 回滚 ' + (f.scrollReversals || 0),
      '空闲: ' + num(f.idleSec, 1) + 's',
      '--- 阻碍 ---',
      '错误提示: ' + (f.errorSignals || 0) + ' / 技术: ' + (f.technicalErrors || 0),
      '脚本异常: ' + (f.runtimeErrors || 0),
      '长任务: ' + (f.longTaskCount || 0) + ' / 最长 ' + num(f.maxLongTask).replace(/\.0$/, '') + 'ms',
      '离线: ' + (f.offline ? '是' : '否'),
      '--- 分数 ---',
      '困惑: ' + pct(scores.confusion),
      '烦躁: ' + pct(scores.frustration),
      '迷路: ' + pct(scores.lost),
      '受阻: ' + pct(scores.blocked),
      '参与: ' + pct(scores.engaged)
    ];

    var reasonList = result.activeReasons && result.activeReasons.length
      ? result.activeReasons
      : (result.reasons || []).filter(function (reason) {
        return result.candidateState && reason.state === result.candidateState;
      }).slice(0, 5);
    if (reasonList.length) {
      lines.push('--- 依据 ---');
      for (var i = 0; i < reasonList.length && i < 5; i++) {
        lines.push('· ' + reasonList[i].detail);
      }
    }

    return lines.join('\n');
  }

  var UserSense = {
    VERSION: VERSION,
    STATES: PROBLEM_STATES.slice(),

    _config: null,
    _collector: null,
    _extractor: null,
    _engine: null,
    _timer: null,
    _listeners: { update: [], statechange: [], trigger: [] },
    _lastResult: null,
    _lastDominant: 'neutral',

    init: function (userConfig) {
      if (!isBrowser) return this;
      if (this._timer || this._collector) this.destroy();

      var config = buildConfig(userConfig);
      this._config = config;

      this._collector = new Collector(config);
      this._extractor = new Extractor(this._collector, config);
      this._engine = new StateEngine(this._extractor, config);

      var self = this;
      this._collector._routeHandler = function () {
        if (self._engine) self._engine.reset();
        self._lastDominant = 'neutral';
      };
      this._collector._onResume = function () {
        if (self._engine) self._engine.reset();
        self._lastDominant = 'neutral';
      };

      this._collector.bind();
      if (config.sections.length) this._collector.setSections(config.sections);

      this._lastResult = null;
      this._lastDominant = 'neutral';

      this._timer = setInterval(function () {
        self._tick();
      }, config.interval);

      return this;
    },

    _tick: function () {
      if (!this._config || !this._engine || !this._collector) return;
      if (document.hidden) return;

      var config = this._config;
      var result = this._engine.evaluate(config.windowMs);
      this._lastResult = result;

      this._emit('update', result);
      if (this._config !== config) return;
      safeCall(config.onUpdate, this, result);
      if (this._config !== config) return;

      if (result.dominant !== this._lastDominant) {
        this._lastDominant = result.dominant;
        this._emit('statechange', result);
        if (this._config !== config) return;
        safeCall(config.onStateChange, this, result);
        if (this._config !== config) return;
      }

      if (result.newEpisode && result.triggered) {
        this._emit('trigger', result);
        if (this._config !== config) return;
        safeCall(config.onTrigger, this, result);
      }
    },

    on: function (event, fn) {
      if (this._listeners[event] && typeof fn === 'function') {
        this._listeners[event].push(fn);
      }
      return this;
    },

    off: function (event, fn) {
      if (this._listeners[event]) {
        this._listeners[event] = this._listeners[event].filter(function (item) { return item !== fn; });
      }
      return this;
    },

    _emit: function (event, data) {
      var listeners = (this._listeners[event] || []).slice();
      for (var i = 0; i < listeners.length; i++) {
        safeCall(listeners[i], this, data);
      }
    },

    getState: function () {
      return this._lastResult;
    },

    getDiagnostics: function (result) {
      return formatDiagnostics(result || this._lastResult);
    },

    getConfig: function () {
      if (!this._config) return null;
      return Object.assign({}, this._config, {
        collect: Object.assign({}, this._config.collect),
        sections: this._config.sections.slice()
      });
    },

    isRunning: function () {
      return !!this._timer;
    },

    setThresholds: function (thresholds) {
      if (!this._config || !thresholds || typeof thresholds !== 'object') return this;
      var limits = {
        triggerScore: [0.3, 0.95],
        exitScore: [0.1, 0.9],
        triggerAfter: [1, 10],
        resolveAfter: [1, 10],
        cooldownMs: [0, 120000],
        interactionTimeoutMs: [3000, 120000],
        responseTimeoutMs: [600, 15000],
        rageWindowMs: [300, 3000],
        rageDistance: [10, 120],
        hoverHesitationMs: [500, 10000]
      };
      Object.keys(limits).forEach(function (key) {
        if (thresholds[key] === undefined) return;
        var range = limits[key];
        var value = clamp(toNumber(thresholds[key], this._config[key]), range[0], range[1]);
        this._config[key] = (key === 'triggerScore' || key === 'exitScore') ? value : Math.round(value);
      }, this);
      if (this._config.exitScore >= this._config.triggerScore) {
        this._config.exitScore = Math.max(0.1, this._config.triggerScore - 0.15);
      }
      return this;
    },

    setSections: function (list) {
      if (this._config) this._config.sections = normalizeSections(list);
      if (this._collector) this._collector.setSections(list);
      return this;
    },

    destroy: function () {
      if (this._timer) clearInterval(this._timer);
      this._timer = null;

      if (this._collector) this._collector.destroy();

      this._collector = null;
      this._extractor = null;
      this._engine = null;
      this._config = null;
      this._lastResult = null;
      this._lastDominant = 'neutral';
      this._listeners = { update: [], statechange: [], trigger: [] };
      return this;
    }
  };

  if (isBrowser) {
    var boot = function () {
      if (global.__USER_SENSE_AUTO__ === false) return;
      if (global.UserSenseConfig === false) return;
      if (UserSense._timer) return;
      UserSense.init(global.UserSenseConfig || {});
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
      boot();
    }
  }

  return UserSense;
});
