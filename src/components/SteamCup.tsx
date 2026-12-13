/** 解いたときに出す、湯気の立つコーヒーカップ */
export function SteamCup() {
  return (
    <svg class="steam-cup" viewBox="0 0 64 72" aria-hidden="true">
      <g class="wisps" fill="none" stroke-linecap="round" stroke-width="2.4">
        <path class="wisp w1" d="M22 40c-5-6 5-10 0-17s4-10 0-16" />
        <path class="wisp w2" d="M32 40c-5-6 5-10 0-17s4-10 0-16" />
        <path class="wisp w3" d="M42 40c-5-6 5-10 0-17s4-10 0-16" />
      </g>
      <g class="cup" fill="none" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M12 44h40v6c0 9-8 15-20 15S12 59 12 50z" class="body" />
        <path d="M52 47h3a5 5 0 0 1 0 10h-3.6" />
        <path d="M8 69h48" />
      </g>
    </svg>
  );
}
