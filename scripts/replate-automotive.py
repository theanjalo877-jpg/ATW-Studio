"""Bake the Monolith in Pearl plate from hand-marked strip keyframes."""
import argparse
import subprocess

import cv2
import numpy as np


# Frame, strip centre x/y, width, height and right-to-left vertical difference.
# Each shot is interpolated independently. The close-up exits the bottom edge.
SHOTS = (
    (
        (0, 131, 861, 404, 58, 15),
        (1, 80, 906, 404, 57, 16),
        (2, 31, 949, 398, 54, 18),
        (3, -25, 986, 414, 55, 18),
        (4, -116, 1052, 406, 58, 18),
        (5, -155, 1069, 405, 52, 18),
    ),
    (
        (83, 634, 636, 69, 18, -5),
        (88, 681, 612, 64, 19, -5),
        (93, 701, 600, 57, 15, -5),
        (98, 707, 588, 60, 19, -5),
        (103, 714, 583, 59, 19, -5),
        (108, 727, 579, 54, 18, -5),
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


def strip_at(frame_number):
    for shot in SHOTS:
        if shot[0][0] <= frame_number <= shot[-1][0]:
            marks = np.asarray(shot)
            x, y, width, height, rise = [
                np.interp(frame_number, marks[:, 0], values)
                for values in marks[:, 1:].T
            ]
            left, right = x - width / 2, x + width / 2
            top, bottom = y - height / 2, y + height / 2
            return np.float32([
                [left, top - rise / 2], [right, top + rise / 2],
                [right, bottom + rise / 2], [left, bottom - rise / 2],
            ])
    return None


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
    feather = cv2.GaussianBlur(hard_mask, (7, 7), 0, borderType=cv2.BORDER_CONSTANT)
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
            strip = strip_at(frame_number)
            if strip is not None:
                composite(frame, strip, stencil)
            encoder.stdin.write(frame.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('FFmpeg failed to encode the plate finish.')
    video.release()


if __name__ == '__main__':
    main()
