import type { SVGProps } from 'react';
type Props = SVGProps<SVGSVGElement> & { size?: number };
const icon = (paths: string[]) =>
  function Icon({ size = 20, ...props }: Props) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {paths.map((d, i) => (
          <path d={d} key={i} />
        ))}
      </svg>
    );
  };
export const Check = icon(['m5 12 4 4L19 6']);
export const CheckCircle = icon(['M22 11a10 10 0 1 1-6-8', 'm9 11 3 3L22 4']);
export const AlertCircle = icon(['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', 'M12 8v4m0 4h.01']);
export const ExternalLink = icon(['M14 3h7v7m0-7L10 14', 'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5']);
export const Inbox = icon(['M4 4h16l2 10v6H2v-6L4 4', 'M2 14h6l2 3h4l2-3h6']);
export const Compass = icon(['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', 'm16 8-3 5-5 3 3-5 5-3']);
export const Calculator = icon(['M5 3h14v18H5z', 'M8 7h8M8 11h1m6 0h1m-8 4h1m6 0h1m-8 3h1m6 0h1']);
export const Target = icon([
  'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  'M12 12h.01',
]);
export const Calendar = icon(['M3 5h18v16H3z', 'M16 3v4M8 3v4M3 11h18']);
export const BookOpen = icon(['M12 5v16M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-2-7-1-10 1']);
export const MessageCircle = icon(['M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.5-5.4A8.5 8.5 0 1 1 21 12']);
export const Sparkles = icon(['m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3']);
export const Users = icon([
  'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
  'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  'M22 21v-2a4 4 0 0 0-3-4M16 3a4 4 0 0 1 0 8',
]);
export const Settings = icon([
  'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8',
  'm9 2-1 3-3 1-3 3v6l3 3 3 1 1 3h6l1-3 3-1 3-3V9l-3-3-3-1-1-3H9',
]);
export const Moon = icon(['M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10']);
export const Sun = icon([
  'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
]);
export const Globe = icon([
  'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  'M2 12h20M12 2c3 3 4 6 4 10s-1 7-4 10c-3-3-4-6-4-10s1-7 4-10',
]);
export const MapPin = icon(['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0', 'M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0']);
export const Search = icon(['M19 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0', 'm15 15 6 6']);
export const Plus = icon(['M12 5v14M5 12h14']);
export const ArrowRight = icon(['M5 12h14', 'm13 6 6 6-6 6']);
export const Bookmark = icon(['M6 3h12v19l-6-4-6 4V3']);
export const Clock = icon(['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', 'M12 6v6l4 2']);
export const Shield = icon(['m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6l9-4']);
export const X = icon(['m6 6 12 12M6 18 18 6']);
export const LogOut = icon(['M9 3H3v18h6M8 12h13m-4-4 4 4-4 4']);
export const Chart = icon(['M4 3v18h17M8 16v-5m5 5V7m5 9V4']);
export const Code = icon(['m8 5-6 7 6 7m8-14 6 7-6 7m-3-16-2 18']);
export const Menu = icon(['M4 6h16M4 12h16M4 18h16']);
export const GraduationCap = icon(['m2 9 10-6 10 6-10 6-10-6', 'M6 12v6c3 3 9 3 12 0v-6M22 9v8']);
