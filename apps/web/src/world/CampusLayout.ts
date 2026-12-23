// Coordinates follow the supplied 2024 Shahe campus diagram. Map units retain
// its relative layout; the diagram is schematic and does not establish meters.
export type Rect = readonly [left: number, top: number, right: number, bottom: number];
export type MapPoint = readonly [x: number, z: number];
export type BuildingKind =
  | 'teaching'
  | 'library'
  | 'public'
  | 'student'
  | 'staff'
  | 'activity'
  | 'office'
  | 'dorm'
  | 'south-dorm'
  | 'design'
  | 'automation';
export type CampusSite = {
  id: string;
  name: string;
  outline: Rect[];
  approach: MapPoint;
  kind?: BuildingKind;
  facing?: 0 | 1 | 2 | 3;
  height?: number;
};
export const mapBounds: Rect = [96, 176, 1954, 1331];
export const mapScale = 0.165;
export function toWorld(x: number, z: number) {
  return [(x - 1025) * mapScale, (z - 753.5) * mapScale] as const;
}

export const sites: CampusSite[] = [
  {
    id: 'teaching',
    name: '教学实验综合楼',
    outline: [[1263, 714, 1541, 947]],
    approach: [1385, 698],
    kind: 'teaching',
    facing: 2,
  },
  {
    id: 'public',
    name: '公共教学楼',
    outline: [[848, 731, 1139, 914]],
    approach: [1010, 962],
    kind: 'public',
  },
  {
    id: 'student',
    name: '学生餐厅',
    outline: [[818, 1145, 1025, 1268]],
    approach: [917, 1131],
    kind: 'student',
    facing: 2,
  },
  {
    id: 'staff',
    name: '教工餐厅',
    outline: [[822, 432, 968, 569]],
    approach: [944, 605],
    kind: 'staff',
  },
  {
    id: 'office',
    name: '综合办公楼',
    outline: [[1016, 242, 1162, 378]],
    approach: [1093, 392],
    kind: 'office',
  },
  {
    id: 'activity',
    name: '学生活动中心',
    outline: [[1017, 432, 1162, 573]],
    approach: [1093, 621],
    kind: 'activity',
  },
  {
    id: 'design',
    name: '数字媒体与设计艺术学院',
    outline: [[1644, 495, 1757, 610]],
    approach: [1707, 641],
    kind: 'design',
  },
  {
    id: 'automation',
    name: '自动化与智能工程学院',
    outline: [
      [1871, 422, 1918, 618],
      [1787, 429, 1871, 478],
      [1795, 507, 1871, 546],
      [1769, 567, 1871, 619],
    ],
    approach: [1856, 638],
    kind: 'automation',
  },
  {
    id: 'north-dorm-a',
    name: '雁北园 A 区',
    outline: [[584, 542, 726, 578]],
    approach: [640, 592],
    kind: 'dorm',
  },
  {
    id: 'north-dorm-b',
    name: '雁北园 B 区',
    outline: [[586, 426, 624, 539]],
    approach: [567, 494],
    kind: 'dorm',
    facing: 3,
  },
  {
    id: 'north-dorm-c',
    name: '雁北园 C 区',
    outline: [[627, 424, 741, 458]],
    approach: [674, 476],
    kind: 'dorm',
  },
  {
    id: 'north-dorm-d1',
    name: '雁北园 D1 区',
    outline: [[726, 425, 759, 577]],
    approach: [766, 505],
    kind: 'dorm',
    facing: 1,
  },
  {
    id: 'north-dorm-d2',
    name: '雁北园 D2 区',
    outline: [[728, 234, 760, 337]],
    approach: [766, 289],
    kind: 'dorm',
    facing: 1,
  },
  {
    id: 'north-dorm-e',
    name: '雁北园 E 区',
    outline: [
      [588, 248, 725, 278],
      [588, 278, 622, 319],
    ],
    approach: [682, 299],
    kind: 'dorm',
  },
  {
    id: 'cyber',
    name: '网络空间安全学院',
    outline: [
      [1650, 250, 1919, 301],
      [1650, 301, 1700, 386],
      [1868, 301, 1919, 387],
    ],
    approach: [1790, 365],
    height: 10,
  },
  {
    id: 'library',
    name: '图书馆',
    outline: [
      [1304, 281, 1487, 607],
      [1253, 329, 1304, 553],
      [1487, 315, 1532, 377],
    ],
    approach: [1440, 631],
    kind: 'library',
    height: 16,
  },
  {
    id: 'flavor',
    name: '风味餐厅',
    outline: [[821, 242, 967, 377]],
    approach: [891, 392],
    height: 7,
  },
  {
    id: 'clinic',
    name: '医务室',
    outline: [[1026, 183, 1142, 213]],
    approach: [1085, 226],
    height: 4,
  },
  { id: 'works', name: '基建处', outline: [[118, 609, 208, 643]], approach: [223, 626], height: 4 },
  {
    id: 's1',
    name: '智慧教学楼 S1',
    outline: [
      [1668, 716, 1871, 788],
      [1668, 788, 1716, 811],
    ],
    approach: [1810, 699],
    height: 11,
  },
  {
    id: 's2',
    name: '人文学院／马克思主义学院 S2',
    outline: [
      [1820, 790, 1871, 905],
      [1669, 906, 1871, 954],
      [1669, 954, 1718, 1018],
    ],
    approach: [1758, 894],
    height: 10,
  },
  {
    id: 's3',
    name: '工程实验楼 S3',
    outline: [
      [1820, 957, 1871, 1101],
      [1668, 1050, 1820, 1101],
    ],
    approach: [1756, 1109],
    height: 10,
  },
  {
    id: 'science',
    name: '理学院',
    outline: [
      [1667, 1148, 1719, 1267],
      [1719, 1221, 1825, 1267],
      [1825, 1148, 1877, 1267],
    ],
    approach: [1770, 1129],
    height: 10,
  },
  {
    id: 'south-dorm-s1',
    name: '雁南园 S1／信息楼',
    outline: [[583, 773, 622, 851]],
    approach: [572, 820],
    kind: 'south-dorm',
    facing: 3,
    height: 15,
  },
  {
    id: 'south-dorm-s2',
    name: '雁南园 S2',
    outline: [
      [618, 773, 757, 803],
      [726, 803, 757, 858],
    ],
    approach: [686, 829],
    kind: 'south-dorm',
    facing: 0,
    height: 15,
  },
  {
    id: 'south-dorm-s3',
    name: '雁南园 S3',
    outline: [[635, 882, 757, 912]],
    approach: [686, 921],
    kind: 'south-dorm',
    facing: 0,
    height: 15,
  },
  {
    id: 'south-dorm-s4',
    name: '雁南园 S4',
    outline: [
      [641, 970, 757, 999],
      [728, 999, 757, 1071],
    ],
    approach: [679, 1012],
    kind: 'south-dorm',
    facing: 0,
    height: 15,
  },
  {
    id: 'south-dorm-s5',
    name: '雁南园 S5',
    outline: [
      [584, 1029, 613, 1102],
      [613, 1073, 757, 1103],
      [728, 1103, 757, 1145],
    ],
    approach: [684, 1116],
    kind: 'south-dorm',
    facing: 0,
    height: 15,
  },
  {
    id: 'south-dorm-s6',
    name: '雁南园 S6',
    outline: [
      [602, 1144, 632, 1303],
      [632, 1276, 757, 1303],
      [632, 1185, 671, 1213],
    ],
    approach: [693, 1246],
    kind: 'south-dorm',
    facing: 1,
    height: 15,
  },
];

export const roads: Rect[] = [
  [96, 654, 1944, 698],
  [534, 213, 563, 1328],
  [778, 213, 804, 1312],
  [1189, 214, 1214, 1331],
  [1591, 216, 1617, 1296],
  [1931, 214, 1949, 1330],
  [548, 211, 1943, 225],
  [555, 396, 1199, 412],
  [561, 477, 783, 491],
  [702, 223, 717, 649],
  [983, 224, 999, 655],
  [798, 975, 1595, 990],
  [798, 1112, 1935, 1127],
  [1048, 1125, 1064, 1281],
  [554, 1298, 1055, 1312],
  [1594, 1282, 1945, 1296],
];
export const lawns: Rect[] = [
  [584, 183, 759, 209],
  [827, 183, 1000, 209],
  [1236, 183, 1927, 209],
  [318, 602, 516, 648],
  [584, 345, 758, 387],
  [585, 590, 758, 632],
  [821, 586, 968, 634],
  [1017, 585, 1160, 634],
  [126, 706, 517, 758],
  [589, 707, 757, 757],
  [816, 998, 1014, 1100],
  [1386, 999, 1583, 1100],
  [1066, 1140, 1174, 1303],
  [1229, 1140, 1336, 1303],
  [1762, 312, 1849, 407],
  [1678, 819, 1809, 895],
  [1732, 970, 1805, 1041],
];
export const futureParcels: Rect[] = [
  [128, 776, 518, 1317],
  [119, 184, 308, 555],
  [311, 184, 517, 230],
  [1358, 1148, 1570, 1292],
];
export const sports: Rect = [318, 249, 518, 598];
export const lake: MapPoint[] = [
  [1023, 989],
  [1078, 1006],
  [1122, 1017],
  [1181, 1031],
  [1224, 1031],
  [1286, 1015],
  [1349, 984],
  [1378, 985],
  [1351, 1022],
  [1320, 1039],
  [1263, 1069],
  [1210, 1094],
  [1140, 1100],
  [1105, 1069],
  [1055, 1052],
  [1039, 1038],
];
