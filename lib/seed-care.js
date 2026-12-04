'use strict';

/**
 * Starter content for the "care" (관리법) page, written in all four languages.
 * It is inserted once when the care items are empty and can be edited or deleted from the admin.
 * General door-lock maintenance knowledge only: no brand rankings, no prices, no promises about specific jobs.
 */
module.exports = [
  {
    ko: { q: '도어락 건전지는 언제 교체해야 하나요?', a: '경고음이 울릴 때까지 기다리지 마시고, 6개월에 한 번은 미리 교체해 주시는 걸 권해요. 교체할 때는 오래된 건전지와 새 건전지를 섞지 말고, 같은 제조사의 새 건전지로 한 번에 전부 바꿔 주세요. 전압이 다른 건전지가 섞이면 누액이 생겨 기판이 상할 수 있어요.' },
    en: { q: "When should I replace the door lock's batteries?", a: "Don't wait until the low-battery alarm goes off — we recommend replacing them every 6 months. When you do, swap out all the batteries at once with new ones from the same brand, rather than mixing old and new. Mixing batteries at different voltages can cause leakage that damages the circuit board." },
    zh: { q: '门锁的电池什么时候该换？', a: '不要等到报警音响起才换，建议每6个月主动更换一次。更换时请不要新旧电池混用，要用同一品牌的新电池一次性全部换掉。不同电压的电池混在一起可能导致漏液，损坏电路板。' },
    ja: { q: 'ドアロックの電池はいつ交換すればいいですか？', a: '警告音が鳴るまで待たずに、6か月に一度は交換することをおすすめします。交換するときは古い電池と新しい電池を混ぜず、同じメーカーの新しい電池に一度に全部交換してください。電圧の異なる電池が混在すると液漏れが起き、基板が傷むことがあります。' },
  },
  {
    ko: { q: '터치식 번호키, 비밀번호가 겉으로 드러날 수 있나요?', a: '자주 누르는 숫자 주변에만 자국이 남을 수 있어요. 번호를 입력하기 전에 손바닥이나 손등으로 패널 전체를 한 번 쓸어서 깨워 주시고, 패널은 가끔 마른 천으로 닦아 주시면 자국 걱정을 줄일 수 있어요.' },
    en: { q: 'Can someone see my code on a touch keypad?', a: "Marks can build up around the numbers you press most often. Before entering your code, wipe the whole panel once with your palm or the back of your hand to wake it up, and wipe the panel with a dry cloth now and then — it helps keep those marks from standing out." },
    zh: { q: '触摸式密码锁，密码会被看出来吗？', a: '经常按的数字周围可能会留下痕迹。输入密码前，先用手掌或手背整体擦一下面板唤醒它，并偶尔用干布擦拭面板，可以减少痕迹带来的风险。' },
    ja: { q: 'タッチ式の暗証番号キー、番号が外から分かってしまいますか？', a: 'よく押す数字の周りだけ跡が残ることがあります。番号を入力する前に、手のひらや手の甲でパネル全体を一度なでて起動させ、パネルはときどき乾いた布で拭いていただくと、跡が目立ちにくくなります。' },
  },
  {
    ko: { q: '도어락은 보통 몇 년 정도 쓸 수 있나요?', a: '제품과 사용 환경에 따라 달라서 정확한 햇수를 말씀드리기는 어려워요. 다만 사용 기간이 오래된 제품은 고장 났을 때 부품을 구하기 어려워질 수 있고, 그만큼 문을 여는 비용까지 더 들 수 있어요. 사용 기간이 꽤 됐다면 고장 전에 미리 교체를 고려해 보시는 것도 방법이에요.' },
    en: { q: 'How many years does a door lock usually last?', a: "It really depends on the product and how it's used, so we can't give an exact number. But for an older lock, parts can become harder to find once something breaks, which can add to the cost of opening the door. If yours has been in use for a long time, it may be worth considering a replacement before it fails." },
    zh: { q: '门锁一般能用几年？', a: '这取决于产品和使用环境，很难给出准确的年数。不过使用年限较长的产品，一旦故障，配件可能比较难找，开门费用也可能因此增加。如果已经使用很久，建议在故障前考虑提前更换。' },
    ja: { q: 'ドアロックは普通何年くらい使えますか？', a: '製品や使用環境によって異なるため、正確な年数をお伝えするのは難しいです。ただ、使用年数が長い製品は故障した際に部品が見つかりにくくなることがあり、その分ドアを開ける費用も増えることがあります。長く使っている場合は、故障する前に交換をご検討いただくのも一つの方法です。' },
  },
  {
    ko: { q: '도어락을 직접 설치해도 될까요?', a: '문의 종류(미는 문·당기는 문·슬라이드 문·유리문 등)와 지금 문의 상태에 따라 설치할 수 있는 제품과 시공 방법이 달라요. 인터넷 영상은 대부분 표준적인 문을 기준으로 설명해서, 직접 설치한 뒤 안에서 갇히거나 밖에서 못 들어가는 경우가 생기기도 해요. 설치 전에 문 전체 사진과 문 옆면(잠금장치가 들어가는 쪽) 사진을 보내 주시면, 그 문에 맞는 제품인지 먼저 확인해 드려요.' },
    en: { q: 'Can I install a door lock myself?', a: "The right product and installation method depend on the type of door (push, pull, sliding, glass, etc.) and its current condition. Most online videos assume a standard door, so a lock installed without checking this can end up trapping you inside or locking you out. Send us photos of the whole door and the side where the lock mechanism goes, and we'll check whether a product fits before you buy." },
    zh: { q: '可以自己安装门锁吗？', a: '门的类型（推拉门、平开门、滑动门、玻璃门等）和目前门的状态不同，能安装的产品和施工方法也不同。网络上的视频大多以标准门为例，如果没有确认就自行安装，有时会出现被锁在里面或外面进不去的情况。安装前请发来门的整体照片和门侧面（锁具安装的一侧）照片，我们会先确认产品是否适合。' },
    ja: { q: 'ドアロックは自分で取り付けてもいいですか？', a: '扉の種類（押し開き・引き開き・引き戸・ガラス扉など）と現在の扉の状態によって、取り付けられる製品や工事方法が異なります。インターネットの動画はほとんど標準的な扉を前提にしているため、確認せずに取り付けると、中に閉じ込められたり外から入れなくなったりすることがあります。取り付け前に扉全体の写真と、扉の側面（錠が入る部分）の写真を送っていただければ、その扉に合う製品かどうか先に確認いたします。' },
  },
  {
    ko: { q: '유리문에 번호키를 달기 전에 확인할 점이 있나요?', a: '유리문은 확인할 부분이 많은 편이에요. 문을 받치는 힌지 상태, 손 끼임 방지 보호대가 있는지, 문틀 테두리가 금속인지(샷시문) 아닌지에 따라 설치할 수 있는 제품과 방법이 달라져요. 사진을 보내 주시면 정확하게 확인해 드리고, 출장을 진행하지 않으면 비용은 받지 않아요.' },
    en: { q: 'What should I check before installing a keypad lock on a glass door?', a: "Glass doors need more checking than most. The condition of the floor hinge, whether there's a finger-guard strip, and whether the door frame's edge is metal (an aluminum-frame door) all affect which product and method will work. Send us photos and we'll check for you — if we don't end up doing the job, there's no charge." },
    zh: { q: '在玻璃门上安装密码锁前需要确认什么？', a: '玻璃门需要确认的内容比较多。地弹簧的状态、是否有防夹手保护条、门框边缘是否为金属（断桥门/铝框门）等，都会影响可安装的产品和方式。请发来照片，我们会为您准确确认；如果最终没有上门施工，不会收取费用。' },
    ja: { q: 'ガラス扉に暗証番号キーを取り付ける前に確認することはありますか？', a: 'ガラス扉は確認すべき点が多い扉です。扉を支えるフロアヒンジの状態、指挟み防止の保護材があるかどうか、扉枠の縁が金属かどうか（サッシ扉かどうか）によって、取り付けられる製品や方法が変わります。写真を送っていただければ正確に確認し、実際に出張しない場合は費用はいただきません。' },
  },
];
