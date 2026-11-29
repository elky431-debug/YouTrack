'use client';

import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CurvePoint } from '@/lib/ranking';

const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('fr-FR');
const dayLabel = (day: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));

/** Courbe d'apparition : vidéos qui taguent le produit (marches) et leurs vues cumulées (aire). */
export function AppearanceChart({ points }: { points: CurvePoint[] }) {
  const hasViews = points.some((p) => p.views !== null);
  return (
    <div className="h-72 w-full" role="img" aria-label="Courbe d'apparition du produit : nombre de vidéos qui le taguent et leurs vues cumulées, jour par jour">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="vues" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fontSize: 11, fill: 'rgb(95 95 102)' }} tickLine={false} axisLine={false} minTickGap={24} />
          {hasViews && (
            <YAxis yAxisId="vues" tickFormatter={(v: number) => compact.format(v)} tick={{ fontSize: 11, fill: 'rgb(95 95 102)' }} tickLine={false} axisLine={false} width={44} />
          )}
          <YAxis yAxisId="videos" orientation="right" allowDecimals={false} tick={{ fontSize: 11, fill: 'rgb(95 95 102)' }} tickLine={false} axisLine={false} width={28} />
          <Tooltip
            labelFormatter={(label) => dayLabel(String(label))}
            formatter={(value, name) => [typeof value === 'number' ? full.format(value) : 'pas encore relevé', name === 'views' ? 'Vues cumulées' : 'Vidéos']}
            contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', fontSize: 12 }}
          />
          <Legend formatter={(name) => (name === 'views' ? 'Vues cumulées' : 'Vidéos qui le taguent')} wrapperStyle={{ fontSize: 12 }} />
          {hasViews && <Area yAxisId="vues" type="monotone" dataKey="views" stroke="var(--chart-1)" strokeWidth={2} fill="url(#vues)" connectNulls />}
          <Line yAxisId="videos" type="stepAfter" dataKey="videos" stroke="var(--chart-2)" strokeWidth={1.5} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
