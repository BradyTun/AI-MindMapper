import { MapDocument, palette } from '@/lib/types';
import { nodeSize, visibleNodes } from '@/lib/tree';

export function MapPreview({ document, className }: { document: MapDocument; className?: string }) {
  const nodes = visibleNodes(document.nodes);
  const left = Math.min(...nodes.map(n => n.x)) - 45;
  const top = Math.min(...nodes.map(n => n.y)) - 60;
  const width = Math.max(...nodes.map(n => n.x + nodeSize(n).width)) - left + 45;
  const height = Math.max(...nodes.map(n => n.y + nodeSize(n).height)) - top + 60;
  return <svg className={className} viewBox={`${left} ${top} ${width} ${height}`} role="img" aria-label="Mind map preview">
    {nodes.map(n => {
      const parent = nodes.find(p => p.id === n.parentId);
      if (!parent) return null;
      const size = nodeSize(n), psize = nodeSize(parent);
      if (document.layout === 'orgchart') {
        const x1 = parent.x + psize.width / 2, y1 = parent.y + psize.height;
        const x2 = n.x + size.width / 2, y2 = n.y;
        return <path key={`edge-${n.id}`} d={`M ${x1} ${y1} V ${(y1+y2)/2} H ${x2} V ${y2}`} fill="none" stroke={palette[n.color].stroke} strokeWidth="2.5" />;
      }
      const side = document.layout === 'tree-left' ? 'left' : document.layout === 'tree-right' ? 'right' : n.side;
      const x1 = parent.x + (side === 'right' ? psize.width : 0), y1 = parent.y + psize.height / 2;
      const x2 = n.x + (side === 'right' ? 0 : size.width), y2 = n.y + size.height / 2;
      return <path key={`edge-${n.id}`} d={`M ${x1} ${y1} C ${(x1+x2)/2} ${y1}, ${(x1+x2)/2} ${y2}, ${x2} ${y2}`} fill="none" stroke={palette[n.color].stroke} strokeWidth="2.5" />;
    })}
    {nodes.map(n => {
      const size = nodeSize(n), color = palette[n.color];
      const lines = n.text.split('\n').slice(0, 3);
      return <g key={n.id}><rect x={n.x} y={n.y} width={size.width} height={size.height} rx="12" fill={color.fill} stroke={color.stroke} strokeWidth="1" /><text x={n.x + size.width/2} y={n.y+size.height/2-(lines.length-1)*9} textAnchor="middle" dominantBaseline="middle" fill={color.text} fontSize="13" fontFamily="Arial, sans-serif">{lines.map((line,i) => <tspan key={i} x={n.x+size.width/2} dy={i ? 18 : 0}>{line.length>25 ? `${line.slice(0,23)}…` : line}</tspan>)}</text></g>;
    })}
  </svg>;
}
