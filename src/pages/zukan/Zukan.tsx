// コーヒー図鑑（設計書 7 章）。入口は世界地図。
import '../../styles/art.css';
import '../../styles/zukan.css';
import type { ZukanView } from '../../app/router';
import { NotFound } from '../NotFound';
import { Top } from './Top';
import { Trip } from './Trip';
import { Cities } from './Cities';
import { Menus } from './Menus';
import { Beans } from './Beans';
import { CardPage } from './CardPage';

export default function Zukan({ view, id }: { view: ZukanView; id?: string }) {
  switch (view) {
    case 'trip': return <Trip />;
    case 'cities': return <Cities />;
    case 'menus': return <Menus />;
    case 'beans': return <Beans />;
    case 'card': return id ? <CardPage id={id} /> : <NotFound />;
    default: return <Top />;
  }
}
