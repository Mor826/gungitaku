// 動的ロード専用・クリア特典アーカイブ『OB会館 軍学同好会 手引書＆戦史補遺』（Ver 0.3.1）
window.Gungi = window.Gungi || {};

window.Gungi.Archive = {
  open() {
    const mv = window.Gungi.Storage.getMultiverseStatus();
    const ereNote =
      mv.taisei && mv.taisei.cleared
        ? '<div class="archive-mv-note">🔗 <strong>『大政稟議』完走メモ：</strong>鳥羽伏見での整然たる収拾があったからこそ、古法と近代が融和したこの静かな21世紀の日常が続いている。</div>'
        : '';
    const tdNote =
      mv.td && mv.td.cleared
        ? '<div class="archive-mv-note">🔗 <strong>『Tactical Command』完走メモ：</strong>もし鳥羽伏見で幕府が敗れ長期内戦へ突入していたなら、旧傍流の軍人たちが後方警備基地へ追いやられながらも国を支える、別の戦後史があったのかもしれない。</div>'
        : '';
    const labNote =
      mv.labScale && mv.labScale.cleared
        ? '<div class="archive-mv-note">🔗 <strong>『ラボ・スケール』完走メモ：</strong>別の歴史を辿った21世紀では、地方の化学メーカー中央研究所で月報と品質管理に頭を抱える技術者たちの姿があったのかもしれない。</div>'
        : '';
    const cicNote =
      mv.cic && mv.cic.cleared
        ? '<div class="archive-mv-note">🔗 <strong>『Tactical Command: CIC』完走メモ：</strong>もしあの夜に古法も秩序も一掃される急進的な変革が起きていたなら、遠い司令室で支持率と相対評価に追われる指揮官が生まれていたのかもしれない。</div>'
        : '';

    const modal = document.getElementById('modal-archive');
    const body = document.getElementById('archive-body');
    if (!modal || !body) return;

    body.innerHTML = `
      <div class="manual-sec">
        <h3>一、高等予備学校OB会館と『軍議卓』の由来</h3>
        <p>
          21世紀においても律令や古典礼法を重視するこの国では、公の場では常に「徳」と「礼」を意識し続けねばならない。
          しかし重厚な木の扉をくぐった高等予備学校の<strong>OB会館</strong>の中だけは、日々の肩書きや立場を忘れて十五歳当時の「ただの同級生」に戻れる聖域である。
        </p>
        <p>
          本作『軍議卓：鳥羽伏見の戦い』は、高等予備学校の武芸祭で行われる本格ダブルブラインド図上演習を、パーラーの酒の肴に15分で遊べるよう簡略化した一般向け卓上遊具である。
        </p>
      </div>

      <div class="manual-sec">
        <h3>二、なぜ本遊具では「徳」と「和歌の余興」が重視されるのか</h3>
        <p>
          古くからの礼法では「勝負に際しては実利を賭ける卑しさを排し、敗れたる者は潔く余興を以てその場の和を盛り上げるを誉れとす」とされている。
          ゆえにOB会館の卓上では、負けた側（あるいは勝っても市街延焼・玉砕強要で『不徳』と裁定された側）が和紙短冊に下手な和歌を一首詠み、全員で笑い合うのが粋な作法として定着している。
        </p>
      </div>

      <div class="manual-sec">
        <h3>三、慶応四年・鳥羽伏見戦史補遺（桑名藩と津藩の去就）</h3>
        <p>
          史実において鳥羽伏見の明暗を分けたのは、第四刻に千両松へ急行した京都所司代・<strong>桑名藩（雷神隊）</strong>の奮戦と、第五刻における山崎口・<strong>津藩（藤堂家）</strong>の去就であった。
          幕府軍が伏見市街の民家延焼を必死に防ぎつつ整然と戦線を維持した姿を見た藤堂家は、「公儀に大義と仁徳あり」と判断して幕府方へ合流。こうして内乱は未然に収束し、敗れた薩長両家へも過酷な改易ではなく「四国八十八か所お遍路三周にて徳を積みなおすべし」との寛大な詔が下されたのである。
        </p>
      </div>

      ${ereNote}${tdNote}${labNote}${cicNote}

      <div class="manual-sec">
        <h3>四、姉妹作ポータル</h3>
        <ul class="small">
          <li><a href="https://mor826.github.io/taisei_ringi/" target="_blank" rel="noopener noreferrer">大政稟議 1840–1870</a>（幕末政争シミュレーション）</li>
          <li><a href="https://mor826.github.io/tactical-command-td/" target="_blank" rel="noopener noreferrer">Tactical Command (TD)</a>（後方警備基地・防衛シミュレーション）</li>
          <li><a href="https://mor826.github.io/lab-scale/" target="_blank" rel="noopener noreferrer">ラボ・スケール（LAB SCALE）</a>（化学メーカー中央研究所シミュレーション）</li>
          <li><a href="https://mor826.github.io/tactical-command-cic/" target="_blank" rel="noopener noreferrer">Tactical Command: CIC</a>（司令室・現代戦術シミュレーション）</li>
        </ul>
      </div>
    `;
    modal.classList.remove('hidden');
  }
};
