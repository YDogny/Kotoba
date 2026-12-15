import { test } from 'node:test';
import assert from 'node:assert/strict';
import { romajiToKana, toRomaji } from '../src/romaji.js';

const WORDS = {
  ねこ: 'neko', がっこう: 'gakkou', しんぶん: 'shinbun', きんえん: "kin'en", こんや: "kon'ya", おんな: 'onna', まっちゃ: 'matcha',
  ちゅうごく: 'chuugoku', つづく: 'tsuzuku', はなぢ: 'hanaji', おおきい: 'ookii', ざっし: 'zasshi', りょこう: 'ryokou',
  こんにちは: 'konnichiwa', では: 'dewa', コーヒー: 'kōhī', パーティー: 'pātī', フォーク: 'fōku', ヴァイオリン: 'vaiorin', チェス: 'chesu', クォート: 'kwōto',
};

test('ROM-01 : une lecture en kana est transcrite en rōmaji', () => {
  for (const [kana, romaji] of Object.entries(WORDS)) assert.equal(toRomaji(kana), romaji, kana);
  assert.equal(toRomaji('あっ'), 'a');
  assert.equal(toRomaji('ハッピー・エンド'), 'happī endo');
});

test('ROM-02 : tout rōmaji affiché permet de retrouver le mot', () => {
  for (const [kana, romaji] of Object.entries(WORDS)) assert.ok(romajiToKana(romaji).includes(kana), romaji);
});

test('ROM-02 : casse, espaces et voyelles longues sont acceptés sous leurs formes courantes', () => {
  for (const [romaji, kana] of [
    ['NEKO', 'ねこ'], ['arigatou gozaimasu', 'ありがとうございます'], ['tōkyō', 'とうきょう'], ['Tôkyô', 'とうきょう'],
    ['ōkii', 'おおきい'], ['koohii', 'コーヒー'], ['terebi', 'テレビ'],
  ]) assert.ok(romajiToKana(romaji).includes(kana), romaji);
});

test('ROM-02 : un texte qui n’est pas du rōmaji ne donne aucune écriture', () => {
  for (const text of ['chat', 'école', 'manger', "l'eau", '%', '']) assert.deepEqual(romajiToKana(text), [], text);
});

test('ROM-02 : un long texte ambigu reste limité', () => {
  assert.ok(romajiToKana('zu'.repeat(50)).length <= 128);
});
