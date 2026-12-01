import { setInList } from '@/app/app/createurs/actions';

/** Ajoute une chaîne à une des listes de l'abonné (offre Marque), puis revient sur `back`. */
export function AddToList({ channelId, lists, back, labels }: { channelId: string; lists: Array<{ id: string; name: string }>; back: string; labels: { addToList: string; add: string; noList: string } }) {
  if (!lists.length) return <span className="text-xs text-muted">{labels.noList}</span>;
  const id = `liste-${channelId}`;
  return (
    <form action={setInList} className="relative flex items-center gap-1.5">
      <input type="hidden" name="channel" value={channelId} />
      <input type="hidden" name="back" value={back} />
      <label htmlFor={id} className="sr-only">
        {labels.addToList}
      </label>
      <select id={id} name="list" className="field h-8 w-36 py-0 text-xs">
        {lists.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <button className="btn-secondary btn-sm h-8">{labels.add}</button>
    </form>
  );
}
