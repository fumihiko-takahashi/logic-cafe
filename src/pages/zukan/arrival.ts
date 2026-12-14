// 行き先を選んだ直後の街のカードに、その旅で受け取ったカードを知らせるための一時的な記録。
// 保存はしない（再読み込みで消えても、旅のノートの「新しく n 枚」と「新」の印で気づける）。
let arrival: { cityId: string; cards: string[] } | null = null;

export function setArrival(cityId: string, cards: string[]): void {
  arrival = cards.length ? { cityId, cards } : null;
}

/** その街に着いたばかりのときに受け取ったカード。ほかのカードを開いたら忘れる */
export function arrivalCards(cityId: string): string[] {
  if (arrival?.cityId === cityId) return arrival.cards;
  arrival = null;
  return [];
}
