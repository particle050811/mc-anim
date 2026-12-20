import Foundation
import IOKit

// IOHID 的温度接口不是公开 Swift API；符号或传感器不可用时由调用方记 null，不影响渲染。
@_silgen_name("IOHIDEventSystemClientCreate") func 建(_ a: CFAllocator?) -> Unmanaged<CFTypeRef>?
@_silgen_name("IOHIDEventSystemClientSetMatching") func 配(_ c: CFTypeRef, _ m: CFDictionary)
@_silgen_name("IOHIDEventSystemClientCopyServices") func 列(_ c: CFTypeRef) -> Unmanaged<CFArray>?
@_silgen_name("IOHIDServiceClientCopyProperty") func 属性(_ s: CFTypeRef, _ k: CFString) -> Unmanaged<CFTypeRef>?
@_silgen_name("IOHIDServiceClientCopyEvent") func 事件(_ s: CFTypeRef, _ t: Int64, _ o: Int32, _ ts: Int64) -> Unmanaged<CFTypeRef>?
@_silgen_name("IOHIDEventGetFloatValue") func 值(_ e: CFTypeRef, _ f: Int32) -> Double

// 统一内存的图形分配和压缩页不会完整出现在 ps 的 RSS 里。只看本次渲染进程树，跳过刚退出的子进程和探针自身。
func treeFootprint(_ root: pid_t) -> UInt64? {
    var pending = [root]
    var seen = Set<pid_t>()
    var total: UInt64 = 0
    var children = [pid_t](repeating: 0, count: 256)
    while let pid = pending.popLast() {
        guard pid > 0, pid != getpid(), seen.insert(pid).inserted else { continue }
        var info = rusage_info_v0()
        let rc = withUnsafeMutablePointer(to: &info) { pointer in
            pointer.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) {
                proc_pid_rusage(pid, RUSAGE_INFO_V0, $0)
            }
        }
        if rc != 0 {
            if pid == root { return nil }
            continue
        }
        total += info.ri_phys_footprint
        // proc_listchildpids 的缓冲长度用字节，返回值是进程个数。
        let count = children.withUnsafeMutableBytes { proc_listchildpids(pid, $0.baseAddress, Int32($0.count)) }
        if count < 0 || count >= children.count { return nil }
        if count > 0 { pending.append(contentsOf: children.prefix(Int(count))) }
    }
    return total
}

if CommandLine.arguments.count == 2, let pid = pid_t(CommandLine.arguments[1]) {
    print(treeFootprint(pid).map { String($0) } ?? "null")
}

guard let c = 建(kCFAllocatorDefault)?.takeRetainedValue() else { print("null"); exit(0) }
配(c, ["PrimaryUsagePage": 0xff00, "PrimaryUsage": 5] as CFDictionary)
let 服务 = 列(c)?.takeRetainedValue() as? [CFTypeRef] ?? []
var 最高: Double? = nil
for s in 服务 {
    let 名 = 属性(s, "Product" as CFString)?.takeRetainedValue() as? String ?? ""
    // tcal 是校准值，不能拿来当芯片温度；这里只取已核对的两组 die 传感器。
    guard 名.hasPrefix("PMU tdie") || 名.hasPrefix("PMU2 tdie"),
          let e = 事件(s, 15, 0, 0)?.takeRetainedValue() else { continue }
    let 温度 = 值(e, 15 << 16)
    if 温度.isFinite && 温度 > 0 && 温度 < 150 { 最高 = max(最高 ?? 温度, 温度) }
}
print(最高.map { String($0) } ?? "null")
