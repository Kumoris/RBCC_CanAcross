import type { Restaurant } from '../matching/types'

// A directory entry can supply evidence for an existing branch, never a menu.
// Recheck both the branch name and street when another release is loaded.
const branches = [
  ['CHABAD', 'GZ_KOSHER_001', '查巴德', '华侨新村和平路31号'],
  ['YUANGANG', 'GZ_00955', '兰州手工拉面', '元岗横路18号'],
  ['SHAMO', 'GZ_00853', '沙漠玉石烤羊肉', '人民北路829-831号首层06房'],
  ['MEILI', 'GZ_00904', '梅里马帮', '东华西路141号'],
  ['HONGHUI', 'GZ_00989', '弘汇西餐厅', '环市中路301-303号'],
  ['MAXIAOHUO_HUANSHI', 'GZ_01353', '马小火', '环市东路418号'],
  ['YIBOER', 'GZ_00452', '伊泊尔', '下塘西路38号'],
  ['NANTIAN', 'GZ_00675', '兰州牛肉面', '南田路796号'],
  ['SIJITIANDI', 'GZ_00318', '兰州拉面', '赤岗北路118号四季天地北座'],
  ['OTANTIK', 'GZ_00258', '欧坦餐厅', '西湾路149号越秀财富公馆'],
  ['SMOKEHOUSE', 'GZ_01271', '迈蒂纳', '西湾路152号财富大厦'],
  ['HUALONG', 'GZ_00421', '化隆牛肉拉面', '南大路工业四路52号华美国际8栋120号'],
].map(([key, id, namePart, address]) => ({ oldId: 'GZ_TOH_' + key, id, namePart, address }))

export function directoryBranch(r: Restaurant) {
  return branches.find(b => b.id === r.id && r.nameZh?.includes(b.namePart) && r.address?.includes(b.address))
}

export function catalogId(oldId?: string) {
  return branches.find(b => b.oldId === oldId)?.id
}
