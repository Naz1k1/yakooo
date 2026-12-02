/** Yakooo 「暮蓝笔记」矢量品牌徽标：靛蓝书签轮廓与金色灵感火花。 */
export function YakoooLogo({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="var(--accent-indigo)" />
      <path
        d="M11 10.5C11 9.67157 11.6716 9 12.5 9H21.5C22.3284 9 23 9.67157 23 10.5V26.2L17 22.4L11 26.2V10.5Z"
        stroke="var(--accent-on-indigo)"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="25.5" cy="10.5" r="3" fill="var(--accent-gold)" />
    </svg>
  );
}
