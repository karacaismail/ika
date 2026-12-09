/* Durum ekranının görünüm modeli (MVVM'deki VM).
   Motorun durumundan ekranın ihtiyaç duyduğu düz veriyi çıkarır. HTML üretmez.
   Bu yüzden tarayıcısız testte çalışır. */
import { nf } from '../../core/format.js';

/* "Şimdi yapılacak iş": sayfa tek bir işi öne çıkarır. Sıra en acil işten başlar.
   Kart riski artıran bir işi önermez. Örneğin kapalı alımı açmayı önermez. */
function nextJob(s, q, liveStop, probs) {
  const stopped = liveStop === 'stopped';
  // Freqtrade durmuşsa döngüsü ilerlemez. Bu, bağlantı sorunu değildir.
  if (s.live && s.health.ft === 'bad' && !stopped) return { key: 'baglanti', tone: 'bad', text: 'İşlem sunucusundan yeni veri gelmiyor.', why: 'Sunucuya ulaşılamıyor ya da Freqtrade yanıt vermiyor. Ekrandaki veri eski olabilir.', button: { label: 'Bağlantı sayfasını aç', href: '#baglanti' } };
  // Korumasız işlem alarmdan önce gelir. Çünkü açık para korumasızdır.
  const bare = s.live ? s.coins.find(c => c.trade && c.trade.onExch === false) : null;
  if (bare) return { key: 'koruma', tone: 'bad', text: bare.id + ' işleminin koruyucu satış emri borsada görünmüyor.', why: 'Fiyat düşerse bu işlem kendiliğinden satılmayabilir. Coin sayfasında işleme bakın.', button: { label: bare.id + ' sayfasını aç', href: '#coin/' + encodeURIComponent(bare.id) } };
  if (s.liveAlert) return { key: 'alarm', tone: 'bad', text: s.liveAlert, why: 'Bu düğme yeni alımı yeniden durdurur. Açık işlemler sürer.', button: { label: 'Yeni alımı durdur', act: 'acil-do', arg: 'entry' } };
  if (s.halted) return { key: 'durdu', tone: 'bad', text: 'IKA durdu. Alım ve satım yapılmıyor.', why: 'Yeniden başlatma kararını yalnız siz verirsiniz.', button: { label: 'Yeniden başlatmayı iste', act: 'resume' } };
  if (q.length) return { key: 'karar', tone: 'human', text: 'Önce şu kararı verin: ' + q[0].title, why: q.length > 1 ? q.length + ' karar sizi bekliyor. Kararlar bu sayfadadır.' : 'Karar bu sayfadadır.', button: { label: 'Karara git', act: 'durum-odak', arg: 'd2' } };
  // Açık sorun varken kart "her şey tamam" gibi görünmez.
  if (probs) return { key: 'sorun', tone: 'warn', text: 'Sizden beklenen iş yok. Ama açık sorun var.', why: 'Sorun bir alttaki bölümde yazıyor.', button: null };
  const open = s.coins.some(c => c.trade);
  if (stopped && open) return { key: 'durmus', tone: 'warn', text: 'Freqtrade durmuş. Açık işlem var.', why: 'Durmuş Freqtrade açık işlemi izlemez. Başlatma düğmesi bir alttaki bölümdedir.', button: null };
  return { key: 'yok', tone: 'ok', text: 'Şu an yapılacak iş yok.', why: stopped ? 'Freqtrade durmuş. Alım ve satım yapılmıyor.' : liveStop === 'reload' ? 'Freqtrade ayarını yeniden okuyor.' : liveStop ? 'Yeni alım kapalı. Açık işlemler sürüyor.' : '', button: null };
}

import { optionsNote } from '../../domain/ika-model.js';
export class DurumViewModel {
  constructor(model) {
    const { E, Y, s } = model, p = s.params, probs = E.openProblems(s), unmeasured = Object.values(s.health).filter(v => v === 'na').length;
    this.halted = !!s.halted;
    // Canlı bağlantıda durumu Freqtrade söyler. Panel durduranın kim olduğunu bilmez.
    this.liveStop = s.live && s.bot !== 'running' ? (s.ftState === 'stopped' ? 'stopped' : s.ftState === 'reload_config' ? 'reload' : 'paused') : '';
    this.status = s.liveAlert ? { tone: 'bad', text: s.liveAlert }
      : s.halted ? { tone: 'bad', text: 'IKA durdu. Alım ve satım yapılmıyor.' }
      : probs.length ? { tone: 'bad', text: probs.length + ' sorun var: ' + probs.map(x => x.name).join(', ') + '.' }
      // Canlı bağlantıda bazı parçalar henüz ölçülmez. Panel ölçmediği parça için "yolunda" demez.
      : unmeasured ? { tone: 'warn', text: 'Ölçülen parçalarda sorun yok. ' + unmeasured + ' parça henüz ölçülmüyor.' }
        : { tone: 'ok', text: 'Her şey yolunda.' };
    this.stopReasons = s.stops.length ? Y.stopReasons(s) : [];
    this.userStop = s.stops.some(x => x.src === 'user') && !s.halted;
    this.health = Y.healthRows(s);
    this.versions = 'Ayar sürümü ' + s.paramsVersion + '. Kural sürümü ' + s.rulesVersion + '.';
    this.problemCount = probs.length;

    const q = s.queue;
    // İlk üç karar seçenekleriyle birlikte gösterilir. Böylece karar bu sayfadan verilir.
    this.pending = { count: q.length, more: Math.max(0, q.length - 3),
      items: q.slice(0, 3).map(x => ({ id: x.id, title: x.title, body: x.body, timeNote: model.decisionTimeNote(x), hasTimeout: x.timeout != null && !model.live, optNote: optionsNote(x.options), options: x.options.map((o, i) => ({ i, risk: !!o.risk, label: o.label, ...Y.optionKind(o) })).sort((a, b) => a.risk - b.risk) })) };

    this.next = nextJob(s, q, this.liveStop, probs.length);

    const total = model.total(), risk = E.openRiskPct(s), openN = s.coins.filter(c => c.trade).length;
    // Yüzdenin para karşılığı. Toplam para bilinmiyorsa ya da sınır yoksa yazı çıkmaz.
    const para = (v, l) => (total > 0 && l > 0 && typeof v === 'number' ? 'Yaklaşık ' + nf((total * v) / 100) + ' USDT. Sınıra ' + nf(Math.max(0, (total * (l - v)) / 100)) + ' USDT kaldı.' : undefined);
    this.money = {
      total, cash: s.cash, minCash: p.minCash, cashShare: total ? (s.cash / total) * 100 : 0,
      measures: [
        { key: 'kayip', label: 'Bugünkü kayıp', value: s.dayLossPct, limit: p.dayLoss, unit: '%', money: para(s.dayLossPct, p.dayLoss), note: 'Sınıra ulaşınca yeni alım gün boyu durur.' },
        { key: 'dusus', label: 'Tepeden düşüş', value: s.ddPct, limit: p.drawdown, unit: '%', note: 'Sınıra ulaşınca IKA her şeyi satar ve durur.' },
        { key: 'risk', label: 'Açık işlemlerin olası kaybı', value: risk, limit: p.openRisk, unit: '%', money: para(risk, p.openRisk), note: openN + ' işlem açık. Sınır dolacaksa IKA yeni alım yapmaz.' },
      ],
    };
    this.allocation = Y.allocation(s).map(a => ({ ...a, capText: a.cap == null ? 'Nakit en az yüzde ' + nf(p.minCash) + ' olmalı.' : 'Üst sınır yüzde ' + nf(a.cap) + '.' }));
    this.feed = s.events.slice(0, 5).map(e => ({ meta: 'Saat ' + e.time + '. ' + Y.whoSentence(e.who), text: e.text }));
  }
}
