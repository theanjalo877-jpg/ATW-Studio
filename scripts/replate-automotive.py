"""Bake the Monolith in Pearl plate from hand-marked strip keyframes."""
import argparse
import subprocess

import cv2
import numpy as np


# Frame, strip centre x/y, width, height and right-to-left vertical difference.
# Each shot is interpolated independently. The close-up exits the bottom edge.
SHOTS = (
    (
        (0, 132, 862, 401, 56, 16),
        (1, 81, 904, 401, 56, 16),
        (2, 31, 947, 398, 56, 17),
        (3, -21, 987, 398, 56, 18),
        (4, -108, 1052, 394, 58, 18),
        (5, -144, 1069, 394, 54, 18),
        (6, -172, 1091, 391, 54, 18),
        (8, -234, 1137, 389, 54, 18),
        (10, -267, 1153, 386, 54, 18),
    ),
    (
        (83, 634, 636, 73, 20, -5),
        (84, 646, 630, 71, 20, -5),
        (85, 656, 624, 69, 20, -5),
        (86, 666, 619.5, 67, 19, -5),
        (87, 676.5, 615, 66, 19, -5),
        (88, 681, 612, 65, 19, -5),
        (90, 689, 607, 64, 19, -5),
        (92, 699, 600, 62, 19, -5),
        (94, 702, 598, 62, 19, -5),
        (96, 704.5, 592, 61, 20, -5),
        (98, 707, 588, 61, 19, -5),
        (100, 710, 586, 60, 18, -5),
        (103, 713.5, 583.5, 59, 18, -5),
        (105, 718.5, 581, 58, 18, -5),
        (108, 726.5, 578.5, 57, 17, -5),
    ),
    (
        (109, 711, 746, 99, 21, -5),
        (111, 707, 749, 101, 22, -5),
        (113, 705, 748, 102, 22, -5),
        (116, 703, 749, 102, 22, -5),
        (118, 703, 750, 102, 22, -5),
        (120, 701, 752, 102, 22, -5),
    ),
)
PLATE_BGR = (17, 14, 12)
STRIP_SIZE = (512, 128)


def track_strips():
    strips = {}
    for shot in SHOTS:
        marks = np.asarray(shot)
        frames = np.arange(shot[0][0], shot[-1][0] + 1)
        x, y, width, height, rise = [
            np.interp(frames, marks[:, 0], values) for values in marks[:, 1:].T
        ]
        left, right = x - width / 2, x + width / 2
        top, bottom = y - height / 2, y + height / 2
        corners = np.stack([
            [left, top - rise / 2], [right, top + rise / 2],
            [right, bottom + rise / 2], [left, bottom - rise / 2],
        ], axis=2).transpose(1, 2, 0)

        # Five-frame quadratic Savitzky–Golay filter, isolated to each shot.
        # Bound the residual to preserve registration at the rapid camera moves.
        padded = np.pad(corners, ((2, 2), (0, 0), (0, 0)), mode='reflect', reflect_type='odd')
        smooth = sum(weight * padded[i:i + len(frames)]
                     for i, weight in enumerate((-3, 12, 17, 12, -3))) / 35
        corners += np.clip(smooth - corners, -1.25, 1.25)
        strips.update(zip(frames, corners.astype(np.float32)))
    return strips


def lettering():
    width, height = STRIP_SIZE
    stencil = np.zeros((height, width), np.uint8)
    label = 'ATW. STUDIO'
    font = cv2.FONT_HERSHEY_DUPLEX
    thickness = 4
    (base_width, _), _ = cv2.getTextSize(label, font, 1, thickness)
    scale = 0.76 * width / base_width
    (text_width, text_height), _ = cv2.getTextSize(label, font, scale, thickness)
    cv2.putText(stencil, label, ((width - text_width) // 2, (height + text_height) // 2),
                font, scale, 255, thickness, cv2.LINE_AA)
    return stencil


def composite(frame, strip, stencil):
    x, y, width, height = cv2.boundingRect(strip)
    left, top = max(0, x), max(0, y)
    right, bottom = min(frame.shape[1], x + width), min(frame.shape[0], y + height)
    if right <= left or bottom <= top:
        return
    local = strip - np.float32([left, top])
    width, height = STRIP_SIZE
    source = np.float32([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]])
    transform = cv2.getPerspectiveTransform(source, local)
    size = (right - left, bottom - top)
    hard_mask = cv2.warpPerspective(np.full_like(stencil, 255), transform, size)
    feather = cv2.GaussianBlur(hard_mask, (7, 7), 0, borderType=cv2.BORDER_REPLICATE)
    alpha = (np.minimum(hard_mask, feather).astype(np.float32) / 255)[..., None]
    ink = cv2.warpPerspective(stencil, transform, size).astype(np.float32)[..., None] / 255
    finish = np.float32(PLATE_BGR) + ink * (np.float32([185, 193, 199]) - PLATE_BGR)
    pixels = frame[top:bottom, left:right]
    pixels[:] = np.rint(pixels * (1 - alpha) + finish * alpha).astype(np.uint8)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('output')
    args = parser.parse_args()
    if args.source == args.output:
        parser.error('Use a separate output path.')
    video = cv2.VideoCapture(args.source)
    if not video.isOpened():
        parser.error('Could not open the source video.')
    width = int(video.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(video.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = video.get(cv2.CAP_PROP_FPS)
    if (width, height, fps, int(video.get(cv2.CAP_PROP_FRAME_COUNT))) != (1920, 1080, 24, 121):
        parser.error('The hand-marked keyframes require the 121-frame 1080p source at 24 fps.')
    strips = track_strips()
    stencil = lettering()
    command = [
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo',
        '-pixel_format', 'bgr24', '-video_size', f'{width}x{height}', '-framerate', str(fps),
        '-i', 'pipe:0', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p',
        '-an', '-movflags', '+faststart', args.output,
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for frame_number in range(121):
            ok, frame = video.read()
            if not ok:
                raise RuntimeError(f'Could not decode frame {frame_number}.')
            strip = strips.get(frame_number)
            if strip is not None:
                composite(frame, strip, stencil)
            encoder.stdin.write(frame.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('FFmpeg failed to encode the plate finish.')
    video.release()


if __name__ == '__main__':
    main()
