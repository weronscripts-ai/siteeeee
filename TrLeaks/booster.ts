// Booster rolü yönetimi: Discord'da boost basan kişinin hesabına "Booster" rolü verir.
// Kullanım:
//   booster.cmd add <eposta>      -> Booster rolü verir
//   booster.cmd remove <eposta>   -> Booster rolünü alır
//   booster.cmd list              -> Booster listesini gösterir
import { readFileSync, writeFileSync } from 'fs';

const USERS_FILE = new URL('./data/users.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

type User = { name: string; email: string; hash: string; created: string; booster?: boolean };

function loadUsers(): User[] {
  try {
    const data = JSON.parse(readFileSync(USERS_FILE, 'utf8'));
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

function saveUsers(users: User[]) {
  writeFileSync(USERS_FILE, JSON.stringify({ users }, null, 2));
}

const [cmd, rawEmail] = process.argv.slice(2);
const email = (rawEmail || '').trim().toLowerCase();
const users = loadUsers();

if (cmd === 'list') {
  const list = users.filter(u => u.booster);
  if (!list.length) console.log('Henüz booster yok.');
  else list.forEach(u => console.log(`${u.name} <${u.email}>`));
} else if (cmd === 'add' || cmd === 'remove') {
  const user = users.find(u => u.email === email);
  if (!user) {
    console.log(`Bu eposta ile kayıt yok: ${email}`);
    process.exit(1);
  }
  if (cmd === 'add') {
    user.booster = true;
    saveUsers(users);
    console.log(`${user.name} artık Booster. Sayfayı yenileyince rolü görünür.`);
  } else {
    delete user.booster;
    saveUsers(users);
    console.log(`${user.name} artık Booster değil.`);
  }
} else {
  console.log('Kullanım: booster.cmd add <eposta> | remove <eposta> | list');
  process.exit(1);
}
