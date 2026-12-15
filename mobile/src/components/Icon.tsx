import Svg, { Circle, Path } from 'react-native-svg';

export type IconName = 'history' | 'insights' | 'home' | 'habits' | 'me';

// Stroke icons from the mockups (24×24 grid, stroke 2).
export function Icon({ name, color, size = 22 }: { name: IconName; color: string; size?: number }) {
  const common = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'history' && <Path {...common} d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />}
      {name === 'insights' && (
        <>
          <Path {...common} d="M21 12A9 9 0 1 1 12 3v9z" />
          <Path {...common} d="M15 2.5A9 9 0 0 1 21.5 9H15z" />
        </>
      )}
      {name === 'home' && <Path {...common} d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />}
      {name === 'habits' && (
        <>
          <Circle {...common} cx={12} cy={12} r={9} />
          <Path {...common} d="m8 12.5 2.7 2.7L16.5 9" />
        </>
      )}
      {name === 'me' && (
        <>
          <Circle {...common} cx={12} cy={8} r={4} />
          <Path {...common} d="M4 21c0-4 4-6 8-6s8 2 8 6" />
        </>
      )}
    </Svg>
  );
}
