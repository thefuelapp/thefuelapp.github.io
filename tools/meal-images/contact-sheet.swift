// Contact sheet of photos with a label under each, for checking meal photos by eye.
// usage: swift tools/meal-images/contact-sheet.swift out.png <cols> <cellWidth> "label|/path/to/image.jpg" ...
// A label may hold two lines separated by "\n". Missing or unreadable images leave a grey cell.
import AppKit
let a = CommandLine.arguments
guard a.count > 4, let cols = Int(a[2]), let cwD = Double(a[3]) else { print("usage: out.png cols cellW label|path ..."); exit(1) }
let out = a[1]
let cw = CGFloat(cwD), ch = cw * 0.72, lh: CGFloat = 38
let items = a.dropFirst(4).map { s -> (String, String) in let p = s.split(separator: "|", maxSplits: 1).map(String.init); return (p[0].replacingOccurrences(of: "\\n", with: "\n"), p.count > 1 ? p[1] : "") }
let rows = (items.count + cols - 1) / cols
let W = CGFloat(cols) * cw, H = CGFloat(rows) * (ch + lh)
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(W), pixelsHigh: Int(H), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSColor.white.setFill(); NSRect(x: 0, y: 0, width: W, height: H).fill()
for (i, (label, path)) in items.enumerated() {
  let c = i % cols, r = i / cols
  let x = CGFloat(c) * cw, top = H - CGFloat(r) * (ch + lh)
  let box = NSRect(x: x + 3, y: top - ch + 3, width: cw - 6, height: ch - 6)
  NSColor(white: 0.85, alpha: 1).setFill(); box.fill()
  if let img = NSImage(contentsOfFile: path), img.size.width > 0 {
    let s = min(box.width / img.size.width, box.height / img.size.height)
    let w = img.size.width * s, h = img.size.height * s
    img.draw(in: NSRect(x: box.midX - w / 2, y: box.midY - h / 2, width: w, height: h))
  }
  let attrs: [NSAttributedString.Key: Any] = [.font: NSFont.boldSystemFont(ofSize: 12), .foregroundColor: NSColor.black]
  (label as NSString).draw(in: NSRect(x: x + 5, y: top - ch - lh + 1, width: cw - 10, height: lh - 2), withAttributes: attrs)
}
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .jpeg, properties: [.compressionFactor: 0.82])!.write(to: URL(fileURLWithPath: out))
