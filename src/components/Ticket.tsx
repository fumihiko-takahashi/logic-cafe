// 旅のきっぷ：スタンプカードが 1 枚埋まるともらえる。使うまでトップに紙のきっぷとして置いておく
import { link } from '../app/router';
import { Postmark } from './Postmark';
import { HOME, cityById } from '../collection/data';
import type { CollectionState } from '../progress/collection';

export function Ticket({ coll }: { coll: CollectionState }) {
  if (coll.tickets <= 0) return null;
  const city = coll.here.cityId ? cityById.get(coll.here.cityId) : null;
  const fromId = city?.id ?? HOME.id;
  const fromName = city?.name ?? HOME.name;
  return (
    <div class="ticket-wrap">
      <a class="ticket" href={link('zukan/trip')}>
        <span class="ticket-main">
          <span class="ticket-kicker">
            旅のきっぷ{coll.tickets > 1 && <span class="ticket-count">{coll.tickets} 枚</span>}
          </span>
          <span class="ticket-route">
            {fromName}
            <span class="ticket-arrow" aria-hidden="true">→</span>
            <span class="ticket-to">次の街</span>
          </span>
          <span class="ticket-go">行き先を選ぶ ›</span>
        </span>
        <span class="ticket-stub" aria-hidden="true">
          <Postmark class="ticket-pm" top={fromId.replace(/-/g, ' ').toUpperCase()} />
        </span>
      </a>
    </div>
  );
}
