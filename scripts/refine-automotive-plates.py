"""Re-letter the Monolith in Pearl plates on the full 121-frame reel.

Each physical plate is tracked frame to frame with masked ECC image registration
(the plate interior is excluded so painted lettering never steers the track), the
four corners are Savitzky-Golay smoothed per shot, and a strip locked to plate
coordinates (at most 60% of the plate width, well inside its border) is filled
with the matte plate tone and fresh ATW. STUDIO lettering. Frame count and
timing are unchanged.
"""
import argparse
import subprocess

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# Reference frame, plate corners (TL, TR, BR, BL) in that frame, ROI padding,
# and the strip in plate coordinates (u0, u1, v0, v1).
SHOTS = (
    (83, 108, 96, [(657, 577), (757, 572), (757, 610), (657, 615)], 45, (.17, .81, .18, .86)),
    (109, 120, 115, [(611, 721), (796, 716), (796, 772), (611, 780)], 40, (.21, .79, .30, .80)),
)
PLATE_RGB = (12, 14, 17)          # #0c0e11
INK_RGB = (214, 219, 224)         # silver-white
FONT = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'
CRITERIA = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6)


def track(gray, first, last, ref, quad, pad):
    quad = np.float32(quad)
    x0, y0 = np.int32(np.maximum(quad.min(0) - pad, 0))
    x1, y1 = np.int32(np.minimum(quad.max(0) + pad, [1920, 1080]))
    template = gray[ref][y0:y1, x0:x1]
    centre = quad.mean(0)
    interior = centre + (quad - centre) * np.float32([.82, .7]) - [x0, y0]
    warps = {ref: np.float32([[1, 0, x0], [0, 1, y0]])}
    for frames in (range(ref + 1, last + 1), range(ref - 1, first - 1, -1)):
        previous, before = ref, None
        for i in frames:
            warp = warps[previous].copy()
            if before is not None:
                warp[:, 2] += warps[previous][:, 2] - warps[before][:, 2]
            coarse = warp.copy()
            coarse[:, 2] /= 2
            _, coarse = cv2.findTransformECC(cv2.resize(template, None, fx=.5, fy=.5),
                                             cv2.resize(gray[i], None, fx=.5, fy=.5),
                                             coarse, cv2.MOTION_AFFINE, CRITERIA, None, 3)
            coarse[:, 2] *= 2
            mask = np.full(gray[i].shape, 255, np.uint8)
            hole = np.c_[interior, np.ones(4, np.float32)] @ coarse.T
            cv2.fillPoly(mask, [np.int32(np.round(hole))], 0)
            _, warp = cv2.findTransformECC(template, gray[i], coarse, cv2.MOTION_AFFINE, CRITERIA, mask, 5)
            warps[i], before, previous = warp, previous, i
    local = np.c_[quad - [x0, y0], np.ones(4, np.float32)]
    return np.stack([local @ warps[i].T for i in range(first, last + 1)])


def savgol(corners, window):
    half = window // 2
    offsets = np.arange(-half, half + 1)
    weights = np.linalg.pinv(np.vander(offsets, 3, increasing=True))[0]
    padded = np.pad(corners, ((half, half), (0, 0), (0, 0)), mode='reflect', reflect_type='odd')
    return sum(w * padded[i:i + len(corners)] for i, w in enumerate(weights))


def stencil(aspect):
    height = 360
    width = int(height * aspect)
    image = Image.new('L', (width, height), 0)
    draw = ImageDraw.Draw(image)
    label, tracking = 'ATW. STUDIO', .16
    size = height
    while True:
        font = ImageFont.truetype(FONT, size)
        advances = [draw.textlength(ch, font=font) for ch in label]
        span = sum(advances) + tracking * size * (len(label) - 1)
        box = font.getbbox('ATWSUDIO')
        if span <= width * .74 and box[3] - box[1] <= height * .42:
            break
        size -= 2
    x = (width - span) / 2
    y = (height - (box[3] - box[1])) / 2 - box[1]
    for ch, advance in zip(label, advances):
        draw.text((x, y), ch, font=font, fill=255)
        x += advance + tracking * size
    return np.asarray(image, np.float32) / 255


def paint(frame, plate, strip_uv):
    u0, u1, v0, v1 = strip_uv
    to_frame = cv2.getPerspectiveTransform(np.float32([[0, 0], [1, 0], [1, 1], [0, 1]]), plate)
    strip = cv2.perspectiveTransform(np.float32([[[u0, v0], [u1, v0], [u1, v1], [u0, v1]]]), to_frame)[0]
    aspect = np.linalg.norm(strip[1] - strip[0]) / np.linalg.norm(strip[3] - strip[0])
    ink = stencil(aspect)
    ss = 4                                   # supersample the warp, then area-downsample
    x0, y0 = np.int32(np.floor(strip.min(0))) - 4
    x1, y1 = np.int32(np.ceil(strip.max(0))) + 4
    local = (strip - [x0, y0]) * ss
    source = np.float32([[0, 0], [ink.shape[1], 0], [ink.shape[1], ink.shape[0]], [0, ink.shape[0]]])
    warp = cv2.getPerspectiveTransform(source, np.float32(local))
    size = ((x1 - x0) * ss, (y1 - y0) * ss)
    coverage = cv2.warpPerspective(np.ones_like(ink), warp, size, flags=cv2.INTER_LINEAR)
    letters = cv2.warpPerspective(ink, warp, size, flags=cv2.INTER_LINEAR)
    coverage = cv2.resize(coverage, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)
    letters = cv2.resize(letters, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)
    # 3 px feather that only fades inward, so the fill never grows past the strip.
    alpha = np.minimum(coverage, cv2.GaussianBlur(coverage, (0, 0), 1.1))[..., None]
    letters = letters[..., None]
    plate_bgr = np.float32(PLATE_RGB[::-1])
    finish = plate_bgr + letters * (np.float32(INK_RGB[::-1]) - plate_bgr)
    region = frame[y0:y1, x0:x1].astype(np.float32)
    frame[y0:y1, x0:x1] = np.rint(region * (1 - alpha) + finish * alpha).astype(np.uint8)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('output')
    args = parser.parse_args()
    if args.source == args.output:
        parser.error('Use a separate output path.')
    video = cv2.VideoCapture(args.source)
    frames = []
    while True:
        ok, frame = video.read()
        if not ok:
            break
        frames.append(frame)
    fps = video.get(cv2.CAP_PROP_FPS)
    if len(frames) != 121 or frames[0].shape[:2] != (1080, 1920) or round(fps) != 24:
        parser.error('Expected the full 121-frame 1080p reel at 24 fps.')
    gray = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32) for f in frames]
    for first, last, ref, quad, pad, strip in SHOTS:
        corners = savgol(savgol(track(gray, first, last, ref, quad, pad), 7), 5)
        for i, plate in zip(range(first, last + 1), corners):
            paint(frames[i], np.float32(plate), strip)
    command = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo',
               '-pixel_format', 'bgr24', '-video_size', '1920x1080', '-framerate', '24', '-i', 'pipe:0',
               '-c:v', 'libx264', '-profile:v', 'high', '-crf', '17', '-pix_fmt', 'yuv420p',
               '-an', '-movflags', '+faststart', args.output]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for frame in frames:
            encoder.stdin.write(frame.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('FFmpeg failed to encode the reel.')


if __name__ == '__main__':
    main()
