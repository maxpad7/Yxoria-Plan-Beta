import { ObjectType } from '@/lib/plan-types';

interface IconProps {
  type: ObjectType;
  size?: number;
  color: string;
}

export function PlanObjectIcon({ type, size = 24, color }: IconProps) {
  const s = size;
  const p = {
    width: s,
    height: s,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (type) {
    case 'board':
      return (<svg {...p}><rect x="2" y="6" width="20" height="12" rx="1" /><line x1="12" y1="18" x2="12" y2="21" /></svg>);
    case 'teacher-desk':
      return (<svg {...p}><rect x="2" y="8" width="20" height="5" rx="0.5" /><line x1="4" y1="13" x2="4" y2="19" /><line x1="20" y1="13" x2="20" y2="19" /><line x1="3" y1="19" x2="21" y2="19" /></svg>);
    case 'desk':
      return (<svg {...p}><rect x="3" y="6" width="18" height="3" rx="0.5" /><line x1="5" y1="9" x2="5" y2="18" /><line x1="19" y1="9" x2="19" y2="18" /><line x1="4" y1="18" x2="20" y2="18" /></svg>);
    case 'table':
      return (<svg {...p}><rect x="2" y="8" width="20" height="4" rx="0.5" /><line x1="4" y1="12" x2="4" y2="18" /><line x1="20" y1="12" x2="20" y2="18" /><line x1="6" y1="18" x2="18" y2="18" /></svg>);
    case 'chair':
      return (<svg {...p}><path d="M7 4v8M17 4v8M7 12h10M7 12l-2 8M17 12l2 8" /></svg>);
    case 'wardrobe':
      return (<svg {...p}><rect x="5" y="3" width="14" height="18" rx="0.5" /><line x1="12" y1="3" x2="12" y2="21" /><circle cx="9.5" cy="12" r="0.5" fill={color} /><circle cx="14.5" cy="12" r="0.5" fill={color} /></svg>);
    case 'shelf':
      return (<svg {...p}><rect x="3" y="4" width="18" height="16" rx="0.5" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="3" y1="14" x2="21" y2="14" /></svg>);
    case 'fan':
      return (<svg {...p}><circle cx="12" cy="10" r="6" /><path d="M12 4v6M6 10h12" /><line x1="12" y1="16" x2="12" y2="21" /></svg>);
    case 'ball':
      return (<svg {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18" /></svg>);
    case 'wall':
      return (<svg {...p}><rect x="2" y="9" width="20" height="6" rx="0.5" /><line x1="8" y1="9" x2="8" y2="15" /><line x1="16" y1="9" x2="16" y2="15" /></svg>);
    case 'sink':
      return (<svg {...p}><path d="M4 12h16v3a4 4 0 01-4 4H8a4 4 0 01-4-4v-3z" /><line x1="10" y1="5" x2="10" y2="12" /><line x1="14" y1="5" x2="14" y2="12" /><line x1="8" y1="5" x2="16" y2="5" /></svg>);
    case 'reading':
      return (<svg {...p}><path d="M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5v14z" /><path d="M4 19.5A2.5 2.5 0 016.5 22H20" /></svg>);
    case 'door':
      return (<svg {...p}><path d="M6 21V4a1 1 0 011-1h7a1 1 0 011 1v17" /><line x1="4" y1="21" x2="20" y2="21" /><circle cx="13" cy="12" r="0.6" fill={color} /></svg>);
    case 'window':
      return (<svg {...p}><rect x="3" y="4" width="18" height="16" rx="0.5" /><line x1="12" y1="4" x2="12" y2="20" /><line x1="3" y1="12" x2="21" y2="12" /></svg>);
    case 'computer':
      return (<svg {...p}><rect x="3" y="4" width="18" height="12" rx="1" /><line x1="8" y1="20" x2="16" y2="20" /><line x1="12" y1="16" x2="12" y2="20" /></svg>);
    case 'student':
      return (<svg {...p}><circle cx="12" cy="8" r="4" /><path d="M4 20a8 8 0 0116 0" /></svg>);
    case 'plate':
      return (<svg {...p}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /></svg>);
    case 'cone':
      return (<svg {...p}><path d="M12 3l6 18H6z" /><line x1="8" y1="21" x2="16" y2="21" /></svg>);
    case 'goal':
      return (<svg {...p}><rect x="3" y="8" width="18" height="10" rx="1" /><line x1="12" y1="8" x2="12" y2="18" /><line x1="3" y1="13" x2="21" y2="13" /></svg>);
    case 'wall-bars':
      return (<svg {...p}><rect x="3" y="6" width="18" height="12" rx="0.5" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="3" y1="14" x2="21" y2="14" /><line x1="9" y1="6" x2="9" y2="18" /><line x1="15" y1="6" x2="15" y2="18" /></svg>);
    case 'vault':
      return (<svg {...p}><rect x="4" y="10" width="16" height="6" rx="1" /><line x1="6" y1="16" x2="6" y2="20" /><line x1="18" y1="16" x2="18" y2="20" /></svg>);
    case 'basket':
      return (<svg {...p}><circle cx="12" cy="7" r="4" /><line x1="12" y1="11" x2="12" y2="20" /><line x1="9" y1="20" x2="15" y2="20" /></svg>);
    case 'net':
      return (<svg {...p}><line x1="2" y1="6" x2="22" y2="6" /><line x1="2" y1="18" x2="22" y2="18" /><line x1="6" y1="6" x2="6" y2="18" /><line x1="12" y1="6" x2="12" y2="18" /><line x1="18" y1="6" x2="18" y2="18" /></svg>);
    case 'high-bar':
      return (<svg {...p}><line x1="4" y1="8" x2="20" y2="8" /><line x1="6" y1="8" x2="6" y2="20" /><line x1="18" y1="8" x2="18" y2="20" /></svg>);
    case 'parallel-bar':
      return (<svg {...p}><line x1="4" y1="8" x2="20" y2="8" /><line x1="4" y1="14" x2="20" y2="14" /><line x1="6" y1="8" x2="6" y2="14" /><line x1="18" y1="8" x2="18" y2="14" /></svg>);
    case 'rope':
      return (<svg {...p}><line x1="12" y1="3" x2="12" y2="21" /><path d="M9 6c1-2 5-2 6 0M9 12c1-2 5-2 6 0" /></svg>);
    case 'bench':
      return (<svg {...p}><rect x="2" y="10" width="20" height="3" rx="0.5" /><line x1="4" y1="13" x2="4" y2="19" /><line x1="20" y1="13" x2="20" y2="19" /></svg>);
    case 'box':
      return (<svg {...p}><rect x="5" y="8" width="14" height="12" rx="0.5" /><line x1="5" y1="8" x2="19" y2="8" /></svg>);
    case 'hoop':
      return (<svg {...p}><circle cx="12" cy="12" r="8" /></svg>);
    case 'line':
      return (<svg {...p}><line x1="2" y1="12" x2="22" y2="12" stroke={color} strokeWidth={3} /></svg>);
    case 'custom':
    default:
      return (<svg {...p}><rect x="4" y="4" width="16" height="16" rx="2" strokeDasharray="3 2" /><line x1="8" y1="12" x2="16" y2="12" /><line x1="12" y1="8" x2="12" y2="16" /></svg>);
  }
}
