const MODAL_CSS = `
:host {
  all: initial;
  color-scheme: dark;
}
* { box-sizing: border-box; }
button {
  font: inherit;
  color: inherit;
  letter-spacing: inherit;
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
}
:focus-visible { outline: 2px solid #f3f3f0; outline-offset: 2px; }
dialog {
  margin: auto;
  padding: 0;
  width: min(760px, calc(100vw - 32px));
  max-height: min(86vh, 840px);
  border: 1px solid #3a3a3d;
  border-radius: 8px;
  background: #0f0f10;
  color: #f3f3f0;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.78);
  font-family: "Inter Tight", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif;
  font-size: 13px;
  line-height: 1.45;
  overflow: hidden;
}
dialog[open] {
  display: flex;
  flex-direction: column;
}
dialog:modal {
  overscroll-behavior: contain;
}
dialog::backdrop {
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(2px);
  overflow: hidden;
  overscroll-behavior: contain;
}
.modal-head {
  flex: none;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px 12px;
  border-bottom: 1px solid #2a2a2c;
  background: #141416;
}
.modal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #f3f3f0;
  overflow-wrap: anywhere;
}
.modal-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #9b9b96;
}
.close-btn {
  flex: none;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  color: #b5b5b0;
}
.close-btn:hover { background: #27272a; color: #fff; }
.slot-tabs {
  flex: none;
  display: flex;
  gap: 6px;
  padding: 8px 18px;
  border-bottom: 1px solid #2a2a2c;
  background: #121214;
  overflow-x: auto;
}
.slot-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 4px;
  border: 1px solid #2e2e32;
  background: #19191b;
  color: #b5b5b0;
  font-size: 12px;
  white-space: nowrap;
}
.slot-tab:hover { color: #f3f3f0; border-color: #4a4a50; }
.slot-tab.active {
  background: #f3f3f0;
  color: #0b0b0b;
  border-color: #f3f3f0;
  font-weight: 600;
}
.badge-best {
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  background: #274229;
  color: #7fd17f;
}
.slot-tab.active .badge-best {
  background: #0b0b0b;
  color: #7fd17f;
}
.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 18px 18px;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.warn-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.warn-pill {
  padding: 3px 8px;
  border-radius: 4px;
  background: rgba(224, 176, 79, 0.14);
  border: 1px solid rgba(224, 176, 79, 0.4);
  color: #f0c56b;
  font-size: 12px;
  font-weight: 500;
}
.section-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 12px 0 6px;
}
.section-bar:first-child { margin-top: 0; }
.section-label {
  font-size: 12px;
  font-weight: 700;
  color: #aeaea9;
}
.slot-rep {
  font-size: 12px;
  color: #9b9b96;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.section-toggle {
  font-size: 12px;
  color: #b5b5b0;
  padding: 4px 10px;
  border: 1px solid #2e2e32;
  border-radius: 4px;
  background: #19191b;
}
.section-toggle:hover { color: #f3f3f0; border-color: #525258; }
.table-wrap {
  overflow-x: auto;
  border: 1px solid #262629;
  border-radius: 6px;
  background: #151517;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
thead th {
  position: sticky;
  top: 0;
  background: #1b1b1e;
  color: #9b9b96;
  font-size: 11px;
  font-weight: 600;
  text-align: right;
  padding: 7px 10px;
  border-bottom: 1px solid #2c2c30;
  white-space: nowrap;
}
thead th:first-child { text-align: left; }
tbody th, tbody td {
  padding: 6px 10px;
  border-bottom: 1px solid #212124;
  font-size: 12.5px;
  white-space: nowrap;
}
tbody tr:last-child th, tbody tr:last-child td { border-bottom: 0; }
tbody th {
  text-align: left;
  font-weight: 500;
  color: #e6e6e2;
}
tbody td { text-align: right; color: #d0d0cb; }
tr.group-row th {
  background: #19191c;
  color: #8b8b86;
  font-size: 11px;
  font-weight: 700;
  padding: 5px 10px;
}
.tag-warn {
  margin-left: 6px;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 10px;
  background: rgba(224, 122, 106, 0.2);
  color: #e07a6a;
}
.up { color: #7fd17f; font-weight: 600; }
.down { color: #e07a6a; font-weight: 600; }
.flat { color: #8b8b86; }
.status-msg { margin: 0; color: #b5b5b0; }
.status-err { margin: 0; color: #ff6a3d; }
.unparsed-box {
  margin-top: 12px;
  padding: 8px 10px;
  border-radius: 6px;
  background: rgba(224, 176, 79, 0.08);
  border: 1px solid rgba(224, 176, 79, 0.25);
  font-size: 12px;
  color: #e0b04f;
}
.unparsed-box ul {
  margin: 4px 0 0;
  padding-left: 18px;
  color: #c9c9c4;
  font-size: 11.5px;
}
`;

export function createPobCompareModal({ doc }) {
  const host = doc.createElement('div');
  host.id = 'poe2zh-pob-modal-host';
  const shadow = host.attachShadow({ mode: 'open' });

  const el = (tag, props = {}, children = []) => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v !== null && v !== undefined) node.setAttribute(k, v);
    }
    for (const child of children) {
      if (child != null) node.appendChild(typeof child === 'string' ? doc.createTextNode(child) : child);
    }
    return node;
  };

  const closeIcon = () => {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 6l12 12M18 6L6 18');
    svg.appendChild(path);
    return svg;
  };

  const state = {
    payload: null,
    activeSlotIdx: 0,
    detailsExpanded: false,
    showAllDetails: false
  };

  const dialog = el('dialog', {
    className: 'pob-modal',
    closedby: 'any',
    'aria-labelledby': 'poe2zh-pob-modal-title',
    onClose: () => {
      dialog.returnValue = '';
      state.payload = null;
    }
  });

  // Prevent Esc inside the modal from bubbling to document and closing the side drawer or triggering page shortcuts.
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
    }
  });

  // Progressive fallback for browsers without native closedby="any" support.
  if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    });
  }

  shadow.appendChild(el('style', { textContent: MODAL_CSS }));
  shadow.appendChild(dialog);

  function renderTable(rows, withGroups = false) {
    const tbody = el('tbody');
    let lastGroup = null;
    for (const r of rows) {
      if (withGroups && r.group !== lastGroup) {
        lastGroup = r.group;
        tbody.appendChild(
          el('tr', { className: 'group-row' }, [
            el('th', { colspan: '4', scope: 'colgroup', textContent: r.group })
          ])
        );
      }
      const labelNodes = [r.label];
      if (r.capDrop) {
        labelNodes.push(el('span', { className: 'tag-warn', textContent: '跌破上限' }));
      }
      tbody.appendChild(
        el('tr', {}, [
          el('th', { scope: 'row' }, labelNodes),
          el('td', { textContent: r.curText }),
          el('td', { textContent: r.nextText }),
          el('td', { className: r.trend, textContent: r.diffText })
        ])
      );
    }
    return el('div', { className: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'PoB 數據比較表格' }, [
      el('table', {}, [
        el('thead', {}, [
          el('tr', {}, [
            el('th', { scope: 'col', textContent: '指標' }),
            el('th', { scope: 'col', textContent: '當前數值' }),
            el('th', { scope: 'col', textContent: '比較後數值' }),
            el('th', { scope: 'col', textContent: '差值 / %' })
          ])
        ]),
        tbody
      ])
    ]);
  }

  function renderSlotPanel(slotDelta) {
    const nodes = [];
    if (slotDelta.warnings?.length) {
      nodes.push(
        el(
          'div',
          { className: 'warn-list' },
          slotDelta.warnings.map((w) => el('span', { className: 'warn-pill', textContent: `⚠ ${w}` }))
        )
      );
    }

    nodes.push(
      el('div', { className: 'section-bar' }, [
        el('span', { className: 'section-label', textContent: `核心數據（${slotDelta.coreRows.length} 項）` }),
        el('span', {
          className: 'slot-rep',
          textContent: slotDelta.replacing ? `取代：${slotDelta.replacing}` : '空槽位',
          title: slotDelta.replacing || ''
        })
      ])
    );
    nodes.push(renderTable(slotDelta.coreRows, false));

    const totalDetailCount = slotDelta.detailRows.length;
    const changedDetailRows = slotDelta.detailRows.filter((r) => r.changed);

    nodes.push(
      el('div', { className: 'section-bar' }, [
        el('button', {
          type: 'button',
          className: 'section-toggle',
          'data-k': 'pob-detail-toggle',
          'aria-expanded': String(state.detailsExpanded),
          textContent: state.detailsExpanded
            ? `▾ 收合詳細數據（${changedDetailRows.length} 項變動 / 共 ${totalDetailCount} 項）`
            : `▸ 展開詳細數據（${changedDetailRows.length} 項變動 / 共 ${totalDetailCount} 項）`,
          onClick: () => {
            state.detailsExpanded = !state.detailsExpanded;
            render();
          }
        }),
        state.detailsExpanded
          ? el('button', {
              type: 'button',
              className: 'section-toggle',
              'data-k': 'pob-detail-all',
              textContent: state.showAllDetails ? '僅顯示有變動項目' : `顯示全部 ${totalDetailCount} 項`,
              onClick: () => {
                state.showAllDetails = !state.showAllDetails;
                render();
              }
            })
          : null
      ])
    );

    if (state.detailsExpanded) {
      const visibleRows = state.showAllDetails ? slotDelta.detailRows : changedDetailRows;
      nodes.push(
        visibleRows.length
          ? renderTable(visibleRows, true)
          : el('p', { className: 'status-msg', textContent: '其餘詳細指標皆無變動。' })
      );
    }

    return nodes;
  }

  function render() {
    if (!state.payload) {
      dialog.replaceChildren();
      return;
    }

    const { name, meta, buildWarnings, summary } = state.payload;
    const metaText = meta
      ? [meta.ascendancy || meta.className, meta.level ? `Lv.${meta.level}` : '', meta.mainSkill ? `主技能：${meta.mainSkill}` : '']
          .filter(Boolean)
          .join(' · ')
      : '';

    const head = el('div', { className: 'modal-head' }, [
      el('div', {}, [
        el('h1', { id: 'poe2zh-pob-modal-title', className: 'modal-title', textContent: name }),
        metaText ? el('div', { className: 'modal-sub', textContent: metaText }) : null
      ]),
      el('button', {
        type: 'button',
        className: 'close-btn',
        'data-k': 'pob-modal-close',
        'aria-label': '關閉',
        onClick: () => close()
      }, [closeIcon()])
    ]);

    const slots = summary?.slots || [];
    if (state.activeSlotIdx >= slots.length) state.activeSlotIdx = 0;

    const tabsBar =
      slots.length > 1
        ? el(
            'div',
            { className: 'slot-tabs', role: 'tablist', 'aria-label': '裝備槽位' },
            slots.map((s, idx) => {
              const isBest = summary.best && s.slot === summary.best.slot;
              return el(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  className: `slot-tab ${idx === state.activeSlotIdx ? 'active' : ''}`,
                  'data-slot': s.slot,
                  'aria-selected': String(idx === state.activeSlotIdx),
                  onClick: () => {
                    state.activeSlotIdx = idx;
                    render();
                  }
                },
                [s.slotLabel, isBest ? el('span', { className: 'badge-best', textContent: '最佳' }) : null]
              );
            })
          )
        : null;

    const bodyChildren = [];
    if (Array.isArray(buildWarnings) && buildWarnings.length > 0) {
      bodyChildren.push(
        el(
          'div',
          { className: 'warn-list' },
          buildWarnings.map((w) => el('span', { className: 'warn-pill', textContent: `⚠ ${w}` }))
        )
      );
    }
    if (summary?.status === 'unsupported') {
      bodyChildren.push(el('p', { className: 'status-msg', textContent: `PoB 不認得這件物品的基底（${summary.detail}），無法比較。` }));
    } else if (summary?.status === 'error') {
      bodyChildren.push(el('p', { className: 'status-err', textContent: `PoB 無法比較這件物品：${summary.detail || summary.error}` }));
    } else if (summary?.status === 'no-slot') {
      bodyChildren.push(el('p', { className: 'status-msg', textContent: '目前使用中的武器組沒有可以放這件物品的槽位。' }));
    } else if (slots.length > 0) {
      bodyChildren.push(...renderSlotPanel(slots[state.activeSlotIdx]));
    }

    if (summary?.unparsed?.length) {
      bodyChildren.push(
        el('div', { className: 'unparsed-box' }, [
          `⚠ 以下 ${summary.unparsed.length} 行詞綴 PoB 尚未支援，差值未計入：`,
          el('ul', {}, summary.unparsed.map((line) => el('li', { textContent: line })))
        ])
      );
    }

    dialog.replaceChildren(head, ...(tabsBar ? [tabsBar] : []), el('div', { className: 'modal-body' }, bodyChildren));
  }

  function close() {
    if (dialog.open) dialog.close();
    state.payload = null;
    dialog.replaceChildren();
  }

  function open(payload) {
    if (!host.isConnected && doc.body) doc.body.appendChild(host);
    state.payload = payload;
    const slots = payload?.summary?.slots || [];
    const bestIdx = payload?.summary?.best ? slots.findIndex((s) => s.slot === payload.summary.best.slot) : 0;
    state.activeSlotIdx = bestIdx >= 0 ? bestIdx : 0;
    state.detailsExpanded = false;
    state.showAllDetails = false;
    render();
    if (!dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal();
    }
  }

  return {
    mount() {
      if (!host.isConnected && doc.body) doc.body.appendChild(host);
    },
    open,
    close,
    isOpen: () => Boolean(dialog.open)
  };
}
