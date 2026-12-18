// Armazém de arquivos do modo demonstração (IndexedDB do navegador).
const BANCO = "gpe-demo-arquivos";
const LOJA = "arquivos";

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}

async function operar<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const tx = db.transaction(LOJA, modo);
    const req = f(tx.objectStore(LOJA));
    tx.oncomplete = () => { ok(req.result as T); db.close(); };
    tx.onerror = () => { erro(tx.error); db.close(); };
  });
}

export const idbGravar = (chave: string, blob: Blob) => operar<IDBValidKey>("readwrite", (s) => s.put(blob, chave));
export const idbLer = (chave: string) => operar<Blob | undefined>("readonly", (s) => s.get(chave));
export const idbApagarTudo = () => operar<undefined>("readwrite", (s) => s.clear());
