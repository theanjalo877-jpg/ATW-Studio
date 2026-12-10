"""Replace plates in the 121-frame Monolith in Pearl source, then encode H.264."""
import argparse
import subprocess

import cv2
import numpy as np

# Camera cuts and manually checked plate corners, clockwise from top left.
# The close-up begins with the left end of the plate outside the image.
SHOTS = (
    (0, 10, {
        0: [(-196, 783), (480, 807), (475, 941), (-196, 909)],
        1: [(-240, 813), (427, 842), (420, 993), (-240, 956)],
        2: [(-275, 844), (366, 878), (363, 1045), (-277, 1006)],
        3: [(-319, 875), (313, 912), (304, 1085), (-323, 1046)],
        4: [(-405, 938), (218, 974), (217, 1154), (-405, 1119)],
        5: [(-431, 952), (180, 989), (176, 1168), (-431, 1132)],
        6: [(-459, 974), (154, 1010), (150, 1190), (-459, 1154)],
        7: [(-485, 988), (124, 1028), (122, 1205), (-485, 1166)],
        8: [(-520, 1015), (90, 1054), (88, 1228), (-520, 1190)],
        10: [(-544, 1032), (63, 1070), (61, 1244), (-544, 1206)],
    }),
    (83, 108, {
        83: [(575, 624), (697, 612), (701, 647), (576, 655)],
        87: [(625, 603), (731, 592), (735, 626), (625, 634)],
        92: [(650, 590), (750, 579), (753, 610), (651, 618)],
        98: [(659, 575), (756, 567), (759, 598), (660, 604)],
        104: [(670, 572), (764, 563), (767, 592), (671, 599)],
        108: [(681, 568), (771, 561), (773, 589), (682, 596)],
    }),
    (109, 120, {
        109: [(622, 718), (800, 710), (799, 767), (620, 776)],
        112: [(616, 720), (796, 713), (797, 771), (614, 779)],
        116: [(612, 721), (797, 716), (797, 773), (609, 779)],
        120: [(607, 722), (794, 718), (793, 776), (604, 783)],
    }),
)
PLATE_WIDTH, PLATE_HEIGHT = 1200, 310
PLATE_PADDING = 4
PADDING_KERNEL = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
CANVAS = np.float32([(0, 0), (PLATE_WIDTH - 1, 0),
                     (PLATE_WIDTH - 1, PLATE_HEIGHT - 1), (0, PLATE_HEIGHT - 1)])


def track(prev, image, old, predicted):
    """Track lettering and screw features, rejecting estimates off the calibrated plate."""
    region = np.zeros_like(prev)
    cv2.fillConvexPoly(region, np.int32(old), 255)
    dark = cv2.inRange(prev, 0, 58)
    dark = cv2.bitwise_and(dark, region)
    dark = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    contours, _ = cv2.findContours(dark, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if contours:
        plate = max(contours, key=cv2.contourArea)
        if cv2.contourArea(plate) >= .72 * cv2.contourArea(old):
            mask = np.zeros_like(region)
            cv2.drawContours(mask, [plate], -1, 255, cv2.FILLED)
            region = cv2.bitwise_and(region, mask)
    points = cv2.goodFeaturesToTrack(prev, 100, .009, 4, mask=region)
    if points is None or len(points) < 8:
        return predicted
    moved, status, _ = cv2.calcOpticalFlowPyrLK(
        prev, image, points, None, winSize=(25, 25), maxLevel=3
    )
    if moved is None:
        return predicted
    back, reverse, _ = cv2.calcOpticalFlowPyrLK(
        image, prev, moved, None, winSize=(25, 25), maxLevel=3
    )
    if back is None:
        return predicted
    good = status.ravel().astype(bool) & reverse.ravel().astype(bool)
    good &= np.linalg.norm((points - back).reshape(-1, 2), axis=1) < 1.2
    if np.count_nonzero(good) < 8:
        return predicted
    matrix, inliers = cv2.findHomography(points[good], moved[good], cv2.RANSAC, 1.2)
    if matrix is None or np.count_nonzero(inliers) < 7:
        return predicted
    corners = cv2.perspectiveTransform(old[None], matrix)[0]
    if not np.isfinite(corners).all() or np.max(np.linalg.norm(corners - predicted, axis=1)) > 4:
        return predicted
    return (.8 * corners + .2 * predicted).astype(np.float32)


def artwork(offset=0):
    image = np.empty((PLATE_HEIGHT, PLATE_WIDTH, 3), np.uint8)
    image[:] = (18, 14, 12)
    gradient = np.linspace(3, -3, PLATE_HEIGHT)[:, None, None]
    noise = np.random.default_rng(2207).normal(0, 1.05, (PLATE_HEIGHT, PLATE_WIDTH, 1))
    image = np.uint8(np.clip(image + gradient + noise, 0, 255))
    font = cv2.FONT_HERSHEY_DUPLEX
    scale, weight = 3.1, 6
    (width, height), _ = cv2.getTextSize("ATW. STUDIO", font, scale, weight)
    cv2.putText(image, "ATW. STUDIO", ((PLATE_WIDTH - width) // 2 + offset, (PLATE_HEIGHT + height) // 2),
                font, scale, (242, 235, 230), weight, cv2.LINE_AA)
    mask = np.zeros(image.shape[:2], np.uint8)
    radius = 16
    cv2.rectangle(mask, (radius, 3), (PLATE_WIDTH - radius - 1, PLATE_HEIGHT - 4), 255, -1)
    cv2.rectangle(mask, (3, radius), (PLATE_WIDTH - 4, PLATE_HEIGHT - radius - 1), 255, -1)
    for x in (radius, PLATE_WIDTH - radius - 1):
        for y in (radius, PLATE_HEIGHT - radius - 1):
            cv2.circle(mask, (x, y), radius - 3, 255, -1)
    return image, mask


def composite(frame, quad, image, mask):
    x, y, w, h = cv2.boundingRect(quad)
    margin = PLATE_PADDING + 3
    left, top = max(0, x - margin), max(0, y - margin)
    right, bottom = min(frame.shape[1], x + w + margin), min(frame.shape[0], y + h + margin)
    if right <= left or bottom <= top:
        return
    matrix = cv2.getPerspectiveTransform(CANVAS, quad - np.float32([left, top]))
    size = (right - left, bottom - top)
    pixels = cv2.warpPerspective(image, matrix, size, flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    alpha = cv2.warpPerspective(mask, matrix, size, flags=cv2.INTER_LINEAR)
    padded = cv2.dilate(alpha, PADDING_KERNEL)
    # Expand only the obsidian backing, preserving letter geometry and perspective.
    pixels[(padded > 0) & (alpha == 0)] = (18, 14, 12)
    alpha = padded
    alpha = cv2.GaussianBlur(alpha, (3, 3), .55).astype(np.float32)[..., None] / 255
    roi = frame[top:bottom, left:right]
    roi[:] = np.rint(pixels * alpha + roi * (1 - alpha)).astype(np.uint8)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("output")
    args = parser.parse_args()
    cv2.setNumThreads(2)
    capture = cv2.VideoCapture(args.source)
    if tuple(int(capture.get(k)) for k in (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT,
                                           cv2.CAP_PROP_FRAME_COUNT)) != (1920, 1080, 121):
        raise ValueError("The tracked clip must match the original 1920×1080, 121-frame source")
    image, mask = artwork()
    closeup, _ = artwork(offset=48)
    command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
               "-pix_fmt", "bgr24", "-s", "1920x1080", "-r", "24", "-i", "pipe:0",
               "-vf", "setsar=1", "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p",
               "-an", "-movflags", "+faststart", args.output]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for index in range(121):
            ok, frame = capture.read()
            if not ok:
                raise RuntimeError(f"Cannot decode frame {index}")
            for start, end, keys in SHOTS:
                if not start <= index <= end:
                    continue
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                if index in keys:
                    quad = np.float32(keys[index])
                else:
                    before = max(k for k in keys if k < index)
                    after = min(k for k in keys if k > index)
                    ratio = (index - before) / (after - before)
                    estimate = np.float32(keys[before]) * (1 - ratio) + np.float32(keys[after]) * ratio
                    tracked = track(previous, gray, last_quad, estimate)
                    strength = min(1., (index - before) / 2, (after - index) / 2)
                    quad = estimate + (tracked - estimate) * strength
                previous, last_quad = gray, quad
                composite(frame, quad, closeup if start == 0 else image, mask)
                break
            encoder.stdin.write(frame.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("FFmpeg failed to encode the showroom clip")
    capture.release()


if __name__ == "__main__":
    main()
