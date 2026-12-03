// Times use quarter notes, including compound meters. Only the documented
// hearings below receive a thematic highlight. All sounding parts are drawn.
function head(voice, measure, offset, len, kind = 0, rate = 1, dir = 1) {
  return { voice, measure, offset, len, kind, rate, dir };
}

export const pieces = [
  {
    id: '2', name: 'Contrapunctus II', label: '附点脉动', mode: 'pulse', anchor: [3, 0],
    moments: [[3, 0], [5, 0]],
    entries: [head(3, 1, 0, 16), head(2, 5, 0, 16), head(1, 9, 0, 16), head(0, 13, 0, 16)]
  },
  {
    id: '3', name: 'Contrapunctus III', label: '旋律倒影', mode: 'inversion', anchor: [1, 0],
    moments: [[1, 0], [5, 0], [23, 1]],
    entries: [
      head(2, 1, 0, 16, 0, 1, -1), head(1, 5, 0, 16, 0, 1, -1),
      head(0, 9, 0, 16, 0, 1, -1), head(3, 15, 0, 16, 0, 1, -1),
      head(0, 23, 1, 12, 0, 1, -1)
    ]
  },
  {
    id: '4', name: 'Contrapunctus IV', label: '错拍的倒影', mode: 'inversion', anchor: [107, 0],
    moments: [[107, 0], [111, 0], [1, 0]],
    entries: [
      head(0, 1, 0, 16, 0, 1, -1), head(1, 5, 0, 16, 0, 1, -1),
      head(2, 11, 0, 16, 0, 1, -1), head(3, 15, 0, 16, 0, 1, -1),
      head(2, 107, 0, 14, 0, 1, -1), head(3, 107, 1, 14, 0, 1, -1),
      head(0, 111, 0, 12, 0, 1, -1), head(1, 111, 0, 12, 0, 1, -1)
    ]
  },
  {
    id: '5', name: 'Contrapunctus V', label: '紧接模仿', mode: 'stretto', anchor: [33, 0],
    moments: [[33, 0], [1, 0]],
    entries: [
      head(1, 1, 0, 14, 0, 1, -1), head(3, 4, 0, 14),
      head(0, 7, 0, 14), head(2, 10, 0, 14, 0, 1, -1),
      head(3, 33, 0, 14), head(0, 33, 2, 14, 0, 1, -1)
    ]
  },
  {
    id: '6', name: 'Contrapunctus VI', label: '双速应答', mode: 'scale', anchor: [1, 0],
    moments: [[1, 0], [3, 2]],
    entries: [
      head(3, 1, 0, 16), head(0, 2, 0, 8, 0, 2, -1),
      head(1, 3, 2, 8, 0, 2), head(2, 7, 0, 8, 0, 2, -1)
    ]
  },
  {
    id: '7', name: 'Contrapunctus VII', label: '音值伸缩', mode: 'scale', anchor: [3, 0],
    moments: [[3, 0], [5, 0], [35, 0], [36, 2], [50, 0], [1, 0]],
    entries: [
      head(2, 1, 0, 8, 0, 2), head(0, 2, 0, 16, 0, 1, -1),
      head(1, 3, 0, 8, 0, 2, -1), head(3, 5, 0, 32, 0, 0.5, -1),
      head(1, 35, 0, 32, 0, 0.5, -1), head(2, 36, 2, 16), head(0, 38, 1, 13),
      head(0, 50, 0, 32, 0, 0.5)
    ]
  },
  {
    id: '8', name: 'Contrapunctus VIII', label: '三主题交织', mode: 'weave', anchor: [147, 2],
    moments: [[147, 2], [1, 2], [39, 2], [94, 1]],
    entries: [
      head(1, 1, 2, 16, 1), head(2, 6, 2, 16, 1), head(0, 11, 2, 16, 1),
      head(0, 39, 2, 16, 1), head(1, 39, 3, 10, 2), head(1, 94, 1, 14, 0, 1, -1),
      head(0, 147, 2, 16, 1), head(1, 148, 0.5, 9, 2), head(2, 148, 1, 14, 0, 1, -1)
    ]
  },
  {
    id: '9', name: 'Contrapunctus IX', label: '十二度换位', mode: 'weave', anchor: [35, 0],
    moments: [[35, 0], [45, 0]],
    exchanges: [{measure: 35, upperKind: 0, lowerKind: 1}, {measure: 45, upperKind: 1, lowerKind: 0}],
    entries: [
      head(1, 1, 1, 16, 1), head(0, 8, 1, 16, 1), head(3, 15, 1, 16, 1), head(2, 22, 1, 16, 1),
      head(0, 35, 0, 32, 0, 0.5), head(2, 35, 1, 24, 1),
      head(2, 45, 0, 32, 0, 0.5), head(1, 45, 1, 24, 1)
    ]
  },
  {
    id: '10', name: 'Contrapunctus X', label: '十度换位', mode: 'weave', anchor: [44, 0],
    moments: [[44, 0], [75, 0], [85, 0], [1, 1], [23, 0]],
    exchanges: [{measure: 44, upperKind: 0, lowerKind: 1}, {measure: 75, upperKind: 0, lowerKind: 1}, {measure: 85, upperKind: 1, lowerKind: 0}],
    entries: [
      head(1, 1, 1, 12, 1), head(2, 3, 3, 12, 1), head(3, 7, 1, 12, 1, 1, -1),
      head(0, 8, 3, 12, 1, 1, -1), head(0, 23, 0, 14, 0, 1, -1),
      head(1, 44, 0, 14, 0, 1, -1), head(2, 44, 1, 12, 1),
      head(0, 75, 0, 14, 0, 1, -1), head(1, 75, 0, 14, 0, 1, -1), head(3, 75, 1, 12, 1),
      head(3, 85, 0, 14, 0, 1, -1), head(0, 85, 2, 10, 1), head(1, 85, 2, 10, 1)
    ]
  },
  {
    id: '11', name: 'Contrapunctus XI', label: '三主题倒影', mode: 'weave', anchor: [145, 3],
    moments: [[145, 3], [158, 1], [1, 1], [27, 2], [89, 3]],
    entries: [
      head(1, 1, 1, 14), head(0, 5, 1, 14), head(3, 9, 1, 14), head(2, 13, 1, 14),
      head(1, 27, 2, 16, 1, 1, -1), head(2, 89, 3, 10, 2, 1, -1),
      head(0, 145, 3, 13, 1, 1, -1), head(1, 146, 0.5, 9, 2, 1, -1), head(2, 146, 1, 14),
      head(0, 158, 1, 14, 0, 1, -1), head(1, 158, 1, 14)
    ]
  },
  {
    id: '12', name: 'Contrapunctus XII', label: '四声部镜像', mode: 'mirror', anchor: [5, 0],
    moments: [[5, 0], [14, 0], [1, 0]],
    pair: '12b', pairVoices: [3, 2, 1, 0],
    entries: [head(3, 1, 0, 24), head(2, 5, 0, 24), head(1, 10, 0, 24), head(0, 14, 0, 24)]
  },
  {
    id: '13', name: 'Contrapunctus XIII', label: '三声部轮换镜像', mode: 'mirror', anchor: [5, 0],
    moments: [[5, 0], [9, 0], [1, 0]],
    pair: '13b', pairVoices: [2, 0, 1], entries: []
  },
  {
    id: '14', name: 'Contrapunctus XIV', label: '未竟的三主题', mode: 'weave', anchor: [233, 0],
    moments: [[233, 0], [1, 2], [114, 1], [193, 2]],
    entries: [
      head(3, 1, 2, 18, 1), head(2, 6, 2, 18, 1), head(1, 11, 2, 18, 1), head(0, 16, 2, 18, 1),
      head(1, 114, 1, 12, 2), head(2, 193, 2, 8, 3),
      head(1, 233, 1, 16, 2), head(3, 234, 2, 18, 1), head(2, 235, 2, 8, 3)
    ]
  },
  {
    id: 'c8', name: 'Canon alla Ottava', label: '八度卡农', mode: 'canon', anchor: [3, 0],
    moments: [[3, 0], [5, 0]],
    delay: 9, leader: 0,
    entries: [head(0, 1, 0, 9, 0, 1, -1), head(1, 5, 0, 9, 0, 1, -1)]
  },
  {
    id: 'c10', name: 'Canon alla Decima', label: '十度卡农', mode: 'canon', anchor: [4, 0],
    moments: [[4, 0], [40, 0], [44, 0]],
    delay: 24, leader: 1, swap: 40,
    entries: [
      head(1, 1, 0, 24, 0, 1, -1), head(0, 5, 0, 24, 0, 1, -1),
      head(0, 40, 0, 24, 0, 1, -1), head(1, 44, 0, 24, 0, 1, -1)
    ]
  },
  {
    id: 'c12', name: 'Canon alla Duodecima', label: '十二度卡农', mode: 'canon', anchor: [7, 0],
    moments: [[7, 0], [34, 0], [42, 0]],
    delay: 32, leader: 1, swap: 34,
    entries: [head(1, 1, 0, 32), head(0, 9, 0, 32), head(0, 34, 0, 32), head(1, 42, 0, 32)]
  },
  {
    id: 'ca', name: 'Canon per Augmentationem in Contrario Motu', label: '反向增值卡农', mode: 'augCanon', anchor: [3, 0],
    moments: [[3, 0], [53, 0], [57, 0]],
    delay: 16, leader: 0, swap: 53,
    entries: [
      head(0, 1, 0, 16), head(1, 5, 0, 32, 0, 0.5, -1),
      head(1, 53, 0, 16), head(0, 57, 0, 32, 0, 0.5, -1)
    ]
  }
];
