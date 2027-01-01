export const route = [];
export const navigation = {
  connect(map, graph) {
    Object.assign(this, { map, graph });
  },
  guide(p, id) {
    this.position = p;
    const goal = this.map.spawns[id];
    this.path = this.graph.route(p, goal);
    this.valid = this.path.length > 0;
    route.length = 0;
    const step = Math.max(6, Math.ceil(this.path.length / 9));
    for (let j = step; j < this.path.length - 4; j += step)
      route.push(this.path[j]);
    route.push([goal.x, goal.z, goal.y]);
    this.onRoute?.();
  },
  update(p) {
    this.position = p;
  },
  draw(ctx, p, index) {
    ctx.strokeStyle = "#647482";
    ctx.lineCap = "round";
    for (const i of this.graph.nearby(p, 255)) {
      const s = this.graph.edge(i);
      ctx.lineWidth = Math.max(4, s.w || 6);
      ctx.beginPath();
      ctx.moveTo(...s.a);
      ctx.lineTo(...s.b);
      ctx.stroke();
    }
    if (!this.valid) return;
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#44ffdf";
    ctx.beginPath();
    for (const a of this.path) ctx.lineTo(...a);
    ctx.stroke();
    ctx.strokeStyle = "white";
    ctx.beginPath();
    ctx.arc(...route[index].slice(0, 2), 10, 0, 7);
    ctx.stroke();
  },
};
