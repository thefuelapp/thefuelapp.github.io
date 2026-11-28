// Resizes a photo to a given width and writes a plain JPEG (quality 0.8). Re-encoding drops all metadata (camera, GPS).
// usage: swift tools/meal-images/resize.swift in.jpg out.jpg 640
import AppKit
let a = CommandLine.arguments
guard a.count == 4, let img = NSImage(contentsOfFile: a[1]), let want = Double(a[3]) else { print("usage: in out width"); exit(1) }
guard let src = img.representations.first else { exit(1) }
let sw = Double(src.pixelsWide), sh = Double(src.pixelsHigh)
let w = Int(min(want, sw)), h = Int((Double(w) * sh / sw).rounded())
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep); NSGraphicsContext.current?.imageInterpolation = .high
img.draw(in: NSRect(x: 0, y: 0, width: w, height: h)); NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .jpeg, properties: [.compressionFactor: 0.8])!.write(to: URL(fileURLWithPath: a[2]))
print("\(w)x\(h)")
