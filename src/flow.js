// Draws tools and the handoffs between them as inline SVG. Each connected group of
// tools becomes its own small diagram, laid out in columns: a tool sits one column
// after the furthest tool that feeds it. When the widest diagram doesn't fit, every
// diagram turns to run top to bottom instead.

const NODE_FONT = '600 13px "Inter Variable", Inter, system-ui, sans-serif';
const LABEL_FONT = '500 12px "Inter Variable", Inter, system-ui, sans-serif';
const NODE_HEIGHT = 40;
const NODE_PAD = 14;
const BADGE_SIZE = 20;
const MARGIN = 2;
const LANE_GAP = 28;
const LAYER_GAP = 48;
const MIN_GAP = 56;
const EDGE_PAD = 18;
const ARC_STEP = 22;
const ARC_CLEARANCE = 26;
const ARROW = 7;
const RADIUS = 6;
const SQUEEZE = 0.85;

const graphs = new WeakMap();
const resizeObserver = typeof ResizeObserver === "function"
  ? new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const graph = graphs.get(target);
      if (graph && target.clientWidth && orientationFor(target, graph) !== target.dataset.orientation) {
        drawFlow(target, graph);
      }
    }
  })
  : null;
const waitingForFont = new Set();
let measureContext;

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function textWidth(text, font) {
  if (measureContext === undefined) measureContext = document.createElement("canvas").getContext("2d");
  if (!measureContext) return String(text).length * 7.5;
  measureContext.font = font;
  return measureContext.measureText(String(text)).width;
}

function nodeWidth(node) {
  const badge = node.badge ? BADGE_SIZE + 8 : 0;
  return Math.ceil(NODE_PAD * 2 + badge + textWidth(node.label, NODE_FONT) * 1.04);
}

function labelWidth(edge) {
  return Math.ceil(textWidth(edge.label, LABEL_FONT) * 1.04);
}

function components(nodes, edges) {
  const parent = new Map(nodes.map((node) => [node.id, node.id]));
  const find = (id) => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root);
    parent.set(id, root);
    return root;
  };
  const usable = edges.filter((edge) => parent.has(edge.from) && parent.has(edge.to) && edge.from !== edge.to);
  usable.forEach((edge) => parent.set(find(edge.from), find(edge.to)));

  const groups = new Map();
  nodes.forEach((node) => {
    const root = find(node.id);
    if (!groups.has(root)) groups.set(root, { nodes: [], edges: [] });
    groups.get(root).nodes.push(node);
  });
  usable.forEach((edge) => groups.get(find(edge.from)).edges.push(edge));
  return [...groups.values()].sort((left, right) => right.nodes.length - left.nodes.length);
}

function arrange({ nodes, edges }) {
  const ids = nodes.map((node) => node.id);
  const incoming = new Map(ids.map((id) => [id, []]));
  const outgoing = new Map(ids.map((id) => [id, []]));
  edges.forEach((edge) => {
    outgoing.get(edge.from).push(edge);
    incoming.get(edge.to).push(edge);
  });

  // Producers before consumers. A loop is broken at the first tool not yet placed.
  const order = [];
  const placed = new Set();
  const waiting = new Map(ids.map((id) => [id, incoming.get(id).length]));
  const queue = ids.filter((id) => !waiting.get(id));
  while (order.length < ids.length) {
    if (!queue.length) queue.push(ids.find((id) => !placed.has(id)));
    const id = queue.shift();
    if (placed.has(id)) continue;
    placed.add(id);
    order.push(id);
    for (const edge of outgoing.get(id)) {
      if (placed.has(edge.to)) continue;
      waiting.set(edge.to, waiting.get(edge.to) - 1);
      if (!waiting.get(edge.to)) queue.push(edge.to);
    }
  }

  const rank = new Map(order.map((id, index) => [id, index]));
  const layer = new Map();
  for (const id of order) {
    const feeds = incoming.get(id).filter((edge) => rank.get(edge.from) < rank.get(id));
    layer.set(id, feeds.length ? Math.max(...feeds.map((edge) => layer.get(edge.from) + 1)) : 0);
  }

  // Keep each tool level with the tools that feed it where there is room.
  const lane = new Map();
  const layerCount = Math.max(...layer.values()) + 1;
  for (let current = 0; current < layerCount; current += 1) {
    const taken = new Set();
    order
      .filter((id) => layer.get(id) === current)
      .map((id) => {
        const feeds = incoming.get(id).filter((edge) => lane.has(edge.from)).map((edge) => lane.get(edge.from));
        const want = feeds.length ? Math.round(feeds.reduce((sum, value) => sum + value, 0) / feeds.length) : 0;
        return { id, want };
      })
      .sort((left, right) => left.want - right.want)
      .forEach(({ id, want }) => {
        let slot = want;
        while (taken.has(slot)) slot += 1;
        taken.add(slot);
        lane.set(id, slot);
      });
  }

  const occupied = new Set(ids.map((id) => `${layer.get(id)}:${lane.get(id)}`));
  const arcCount = new Map();
  const routed = edges.map((edge) => {
    const fromLayer = layer.get(edge.from);
    const toLayer = layer.get(edge.to);
    const fromLane = lane.get(edge.from);
    const toLane = lane.get(edge.to);
    let kind = "straight";
    if (toLayer <= fromLayer) kind = "back";
    else if (fromLane === toLane) {
      for (let between = fromLayer + 1; between < toLayer; between += 1) {
        if (occupied.has(`${between}:${fromLane}`)) kind = "over";
      }
    }
    let level = 0;
    let arcLane = fromLane;
    if (kind !== "straight") {
      arcLane = kind === "over" ? fromLane : Math.max(fromLane, toLane);
      const key = `${kind}:${arcLane}`;
      level = (arcCount.get(key) || 0) + 1;
      arcCount.set(key, level);
    }
    return { ...edge, kind, level, arcLane, fromLayer, toLayer, fromLane, toLane };
  });

  return {
    nodes,
    edges: routed,
    layer,
    lane,
    layerCount,
    laneCount: Math.max(...lane.values()) + 1,
    arcCount,
  };
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function place(arranged, orientation) {
  const { nodes, edges, layer, lane, layerCount, laneCount, arcCount } = arranged;
  const width = new Map(nodes.map((node) => [node.id, nodeWidth(node)]));
  const arcs = (kind, index) => arcCount.get(`${kind}:${index}`) || 0;
  const arcLabels = (kind, index) => Math.max(0, ...edges
    .filter((edge) => edge.kind === kind && edge.arcLane === index)
    .map(labelWidth));
  const boxes = new Map();
  let canvasWidth;
  let canvasHeight;

  if (orientation === "horizontal") {
    const layerWidth = Array.from({ length: layerCount }, (_, index) => Math.max(
      ...nodes.filter((node) => layer.get(node.id) === index).map((node) => width.get(node.id)),
    ));
    const gapWidth = Array.from({ length: Math.max(0, layerCount - 1) }, (_, index) => Math.max(
      MIN_GAP,
      ...edges
        .filter((edge) => edge.kind === "straight" && edge.fromLayer === index && edge.toLayer === index + 1)
        .map((edge) => labelWidth(edge) + EDGE_PAD * 2 + ARROW),
    ));
    // Room for the arcs that jump over a tool, plus half a label's height.
    const arcRoom = (kind, index) => (arcs(kind, index) ? ARC_CLEARANCE + (arcs(kind, index) - 1) * ARC_STEP + 8 : 0);
    const above = Array.from({ length: laneCount }, (_, index) => arcRoom("over", index));
    const below = Array.from({ length: laneCount }, (_, index) => arcRoom("back", index));
    const layerX = layerWidth.map((_, index) => MARGIN + sum(layerWidth.slice(0, index)) + sum(gapWidth.slice(0, index)));
    const laneY = [];
    let cursor = MARGIN;
    for (let index = 0; index < laneCount; index += 1) {
      cursor += above[index];
      laneY.push(cursor);
      cursor += NODE_HEIGHT + below[index] + (index < laneCount - 1 ? LANE_GAP : 0);
    }
    nodes.forEach((node) => {
      const column = layer.get(node.id);
      const w = width.get(node.id);
      boxes.set(node.id, { x: layerX[column] + (layerWidth[column] - w) / 2, y: laneY[lane.get(node.id)], w, h: NODE_HEIGHT });
    });
    canvasWidth = MARGIN * 2 + sum(layerWidth) + sum(gapWidth);
    canvasHeight = cursor + MARGIN;
  } else {
    const laneWidth = Array.from({ length: laneCount }, (_, index) => Math.max(
      ...nodes.filter((node) => lane.get(node.id) === index).map((node) => width.get(node.id)),
      ...edges.filter((edge) => edge.kind === "straight" && edge.fromLane === index).map((edge) => labelWidth(edge) + 8),
    ));
    const side = (kind, index) => (arcs(kind, index) ? ARC_CLEARANCE / 2 + (arcs(kind, index) - 1) * ARC_STEP + 6 + arcLabels(kind, index) + 4 : 0);
    const laneX = [];
    let cursor = MARGIN;
    for (let index = 0; index < laneCount; index += 1) {
      cursor += side("back", index);
      laneX.push(cursor);
      cursor += laneWidth[index] + side("over", index) + (index < laneCount - 1 ? LANE_GAP : 0);
    }
    nodes.forEach((node) => {
      const column = lane.get(node.id);
      const w = width.get(node.id);
      boxes.set(node.id, {
        x: laneX[column] + (laneWidth[column] - w) / 2,
        y: MARGIN + layer.get(node.id) * (NODE_HEIGHT + LAYER_GAP),
        w,
        h: NODE_HEIGHT,
        laneLeft: laneX[column],
        laneRight: laneX[column] + laneWidth[column],
      });
    });
    canvasWidth = cursor + MARGIN;
    canvasHeight = MARGIN * 2 + layerCount * NODE_HEIGHT + (layerCount - 1) * LAYER_GAP;
  }

  return {
    orientation,
    nodes,
    edges,
    boxes,
    width: Math.ceil(canvasWidth),
    height: Math.ceil(canvasHeight),
  };
}

function arrowHead(x, y, dx, dy) {
  const baseX = x - dx * ARROW;
  const baseY = y - dy * ARROW;
  const px = -dy * 4;
  const py = dx * 4;
  return `M${x} ${y} L${baseX + px} ${baseY + py} L${baseX - px} ${baseY - py} Z`;
}

function route(edge, boxes, orientation) {
  const from = boxes.get(edge.from);
  const to = boxes.get(edge.to);
  const r = RADIUS;
  const back = ARROW - 1;

  if (orientation === "horizontal") {
    if (edge.kind === "straight") {
      const x1 = from.x + from.w;
      const y1 = from.y + from.h / 2;
      const x2 = to.x;
      const y2 = to.y + to.h / 2;
      const end = x2 - back;
      const mid = (x1 + end) / 2;
      return {
        d: y1 === y2 ? `M${x1} ${y1} H${end}` : `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${end} ${y2}`,
        head: arrowHead(x2, y2, 1, 0),
        label: { x: (x1 + x2) / 2, y: (y1 + y2) / 2, anchor: "middle" },
      };
    }
    const over = edge.kind === "over";
    const x1 = from.x + from.w / 2;
    const x2 = to.x + to.w / 2;
    const y1 = over ? from.y : from.y + from.h;
    const y2 = over ? to.y : to.y + to.h;
    const reach = ARC_CLEARANCE + (edge.level - 1) * ARC_STEP;
    const yTurn = over ? Math.min(y1, y2) - reach : Math.max(y1, y2) + reach;
    const v = over ? 1 : -1;
    const h = x2 > x1 ? 1 : -1;
    const end = y2 - v * back;
    return {
      d: `M${x1} ${y1} V${yTurn + v * r} Q${x1} ${yTurn} ${x1 + h * r} ${yTurn} H${x2 - h * r} Q${x2} ${yTurn} ${x2} ${yTurn + v * r} V${end}`,
      head: arrowHead(x2, y2, 0, v),
      label: { x: (x1 + x2) / 2, y: yTurn, anchor: "middle" },
    };
  }

  if (edge.kind === "straight") {
    const x1 = from.x + from.w / 2;
    const y1 = from.y + from.h;
    const x2 = to.x + to.w / 2;
    const y2 = to.y;
    const end = y2 - back;
    const mid = (y1 + end) / 2;
    return {
      d: x1 === x2 ? `M${x1} ${y1} V${end}` : `M${x1} ${y1} C${x1} ${mid} ${x2} ${mid} ${x2} ${end}`,
      head: arrowHead(x2, y2, 0, 1),
      label: { x: (x1 + x2) / 2, y: (y1 + y2) / 2, anchor: "middle" },
    };
  }
  const over = edge.kind === "over";
  const x1 = over ? from.x + from.w : from.x;
  const x2 = over ? to.x + to.w : to.x;
  const y1 = from.y + from.h / 2;
  const y2 = to.y + to.h / 2;
  const reach = ARC_CLEARANCE / 2 + (edge.level - 1) * ARC_STEP;
  const xTurn = over
    ? Math.max(from.laneRight, to.laneRight) + reach
    : Math.min(from.laneLeft, to.laneLeft) - reach;
  const h = over ? 1 : -1;
  const v = y2 > y1 ? 1 : -1;
  const end = x2 + h * back;
  return {
    d: `M${x1} ${y1} H${xTurn - h * r} Q${xTurn} ${y1} ${xTurn} ${y1 + v * r} V${y2 - v * r} Q${xTurn} ${y2} ${xTurn - h * r} ${y2} H${end}`,
    head: arrowHead(x2, y2, -h, 0),
    label: { x: xTurn + h * 6, y: (y1 + y2) / 2, anchor: over ? "start" : "end" },
  };
}

function dataAttributes(data = {}) {
  return Object.entries(data)
    .map(([key, value]) => ` data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}="${escapeXml(value)}"`)
    .join("");
}

function wrapLink(item, className, body) {
  if (!item.href) return `<g class="${className}">${body}</g>`;
  return `<a class="${className}" href="${escapeXml(item.href)}"${dataAttributes(item.data)}${item.ariaLabel ? ` aria-label="${escapeXml(item.ariaLabel)}"` : ""}>${body}</a>`;
}

function svgFor(placed, label) {
  const { boxes } = placed;
  const edges = placed.edges.map((edge) => {
    const path = route(edge, boxes, placed.orientation);
    const classes = ["flow-edge", edge.dashed ? "is-dashed" : "", edge.dim ? "is-dim" : ""].filter(Boolean).join(" ");
    return wrapLink(edge, classes, `${edge.title ? `<title>${escapeXml(edge.title)}</title>` : ""}
      <path class="flow-edge-hit" d="${path.d}" />
      <path class="flow-edge-line" d="${path.d}" />
      <path class="flow-edge-arrow" d="${path.head}" />
      <text class="flow-edge-label" x="${path.label.x}" y="${path.label.y}" text-anchor="${path.label.anchor}" dominant-baseline="central">${escapeXml(edge.label)}</text>`);
  }).join("");

  const nodes = placed.nodes.map((node) => {
    const box = boxes.get(node.id);
    const classes = ["flow-node", node.selected ? "is-selected" : "", node.dim ? "is-dim" : ""].filter(Boolean).join(" ");
    const centerY = box.y + box.h / 2;
    const badge = node.badge
      ? `<circle class="flow-node-badge" cx="${box.x + NODE_PAD + BADGE_SIZE / 2}" cy="${centerY}" r="${BADGE_SIZE / 2}" />
        <text class="flow-node-badge-text" x="${box.x + NODE_PAD + BADGE_SIZE / 2}" y="${centerY}" text-anchor="middle" dominant-baseline="central">${escapeXml(node.badge)}</text>`
      : "";
    const textX = node.badge ? box.x + NODE_PAD + BADGE_SIZE + 8 : box.x + box.w / 2;
    return wrapLink(node, classes, `${node.title ? `<title>${escapeXml(node.title)}</title>` : ""}
      <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="4" />
      ${badge}
      <text class="flow-node-label" x="${textX}" y="${centerY}" text-anchor="${node.badge ? "start" : "middle"}" dominant-baseline="central">${escapeXml(node.label)}</text>`);
  }).join("");

  return `<svg class="flow-svg" viewBox="0 0 ${placed.width} ${placed.height}" width="${placed.width}" height="${placed.height}" role="group" aria-label="${escapeXml(label)}">${edges}${nodes}</svg>`;
}

function describe(component) {
  const names = new Map(component.nodes.map((node) => [node.id, node.label]));
  return component.edges
    .map((edge) => `${names.get(edge.from)} to ${names.get(edge.to)}: ${edge.label}`)
    .join("; ");
}

function orientationFor(canvas, graph) {
  const widest = Math.max(0, ...components(graph.nodes, graph.edges)
    .map((component) => place(arrange(component), "horizontal").width));
  return !canvas.clientWidth || canvas.clientWidth >= widest * SQUEEZE ? "horizontal" : "vertical";
}

/**
 * Render a graph of { nodes: [{ id, label, badge?, href?, data?, ariaLabel?, title?, selected?, dim? }],
 * edges: [{ from, to, label, dashed?, href?, data?, title?, dim? }] } into canvas.
 */
export function drawFlow(canvas, graph) {
  graphs.set(canvas, graph);
  resizeObserver?.observe(canvas);
  const orientation = orientationFor(canvas, graph);
  canvas.dataset.orientation = orientation;
  canvas.innerHTML = components(graph.nodes, graph.edges)
    .map((component) => svgFor(place(arrange(component), orientation), describe(component) || component.nodes[0].label))
    .join("");

  // Sizes are measured with the page font; redraw once it has loaded if it wasn't ready.
  if (document.fonts && !document.fonts.check(NODE_FONT)) {
    if (!waitingForFont.size) {
      Promise.all([document.fonts.load(NODE_FONT), document.fonts.load(LABEL_FONT)]).then(() => {
        const pending = [...waitingForFont];
        waitingForFont.clear();
        pending.forEach((target) => {
          if (target.isConnected && graphs.get(target)) drawFlow(target, graphs.get(target));
        });
      }, () => {});
    }
    waitingForFont.add(canvas);
  }
}
