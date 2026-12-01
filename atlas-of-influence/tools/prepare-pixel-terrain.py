"""Author deterministic original pixel terrain from geographic geometry and biome classes.

Natural Earth II is sampled only into coarse reference classes. Its pixels are
never used as a background. The chosen concept is not edited or sampled.
Python/Pillow/NumPy are authoring tools, not requirements of the game.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import platform
import shutil
import time
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, __version__ as pillow_version

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'assets/maps/terrain'
PUBLIC = ROOT / 'frontend/public/maps/terrain'
GEOMETRY = ROOT / 'assets/maps/generated/world-detail.json'
GEOMETRY_SHA = '1c9887bc528d0cb4a663bfe82f0d507a1d18d737d71c73efb2fbe935fc458e98'
GEOGRAPHY_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson'
GEOGRAPHY_SOURCE_SHA = '239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255'
REFERENCE = ROOT / '.local/asset-sources/ne2-50m-lc-sr-w.zip'
REFERENCE_SHA = 'b365dd3b7be9b0db171f14f764e09f81a00d8bf9f294392258d2b044e5815353'
PHYSICAL = ROOT / '.local/asset-sources/ne-10m-geography-regions-polys.geojson'
PHYSICAL_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_geography_regions_polys.geojson'
PHYSICAL_SHA = 'b7b26e50ea917d3696aec87f932def2bf5f890f5770e441d59c162c6f4c92a77'
OCEAN_ART = ROOT / 'assets/art/miniatures/ocean-water-v1.png'
OCEAN_ART_SHA = '24a8394cd8773854d5fe0328819f2fd98f6af5b5d39bda36495e7f36dfdad775'
SEED = 713029
WORLD_W, WORLD_H, TILE = 10800, 5400, 900
PAD = 48
PALETTE = {
    'ocean': ['#0a3e66'],
    'shelf': ['#2a8e9d'],
    'grass': ['#6b8c42', '#78994b', '#88a454', '#99af60'],
    'forest': ['#2b5739', '#356942', '#477f46', '#68964c', '#8eae61'],
    'dry': ['#7e9146', '#93a153', '#a3aa63', '#b4b575'],
    'desert': ['#bba06b', '#cdb47a', '#dac48c', '#e3d3a0'],
    'rock': ['#52634e', '#78866b', '#a0a68b', '#c3c5a8'],
    'sand': ['#c9b57c', '#e4cf91'],
}

def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()

def rgb(value: str) -> tuple[int, int, int]:
    return tuple(bytes.fromhex(value.lstrip('#')))

def mirror_indices(values, length: int):
    """Reflect repeat coordinates at both edges without altering source pixels."""
    position = np.mod(np.asarray(values, dtype=np.int64), length * 2)
    return np.where(position < length, position, length * 2 - 1 - position)

def hash_grid(x, y, salt=0):
    # Reduce signed world coordinates before multiplying. This preserves the
    # intended modulo-2^32 hash without NumPy scalar-overflow warnings at padding.
    x = (np.asarray(x, dtype=np.int64) & 0xffffffff).astype(np.uint64)
    y = (np.asarray(y, dtype=np.int64) & 0xffffffff).astype(np.uint64)
    value = (x * np.uint64(374761393) + y * np.uint64(668265263)
             + np.uint64(SEED + salt * 1447)) & np.uint64(0xffffffff)
    value = ((value ^ (value >> np.uint64(13))) * np.uint64(1274126177)) & np.uint64(0xffffffff)
    return ((value ^ (value >> np.uint64(16))) & np.uint64(0xffffff)).astype(np.float32) / 16777215

def noise(x, y, scale, salt):
    fx, fy = x / scale, y / scale
    ix, iy = np.floor(fx).astype(np.int64), np.floor(fy).astype(np.int64)
    sx, sy = fx - ix, fy - iy
    sx, sy = sx * sx * (3 - 2 * sx), sy * sy * (3 - 2 * sy)
    return ((hash_grid(ix, iy, salt) * (1 - sx) + hash_grid(ix + 1, iy, salt) * sx) * (1 - sy)
            + (hash_grid(ix, iy + 1, salt) * (1 - sx) + hash_grid(ix + 1, iy + 1, salt) * sx) * sy)

class Painter:
    def __init__(self):
        if digest(GEOMETRY) != GEOMETRY_SHA:
            raise SystemExit('Unexpected geographic geometry hash.')
        if digest(REFERENCE) != REFERENCE_SHA:
            raise SystemExit('Unexpected biome-reference archive hash.')
        if digest(PHYSICAL) != PHYSICAL_SHA:
            raise SystemExit('Unexpected physical-region source hash.')
        if not OCEAN_ART.is_file():
            raise SystemExit('Missing required original ocean artwork: assets/art/miniatures/ocean-water-v1.png')
        if digest(OCEAN_ART) != OCEAN_ART_SHA:
            raise SystemExit('Unexpected original ocean artwork hash.')
        def prepare_features(features):
            prepared_features = []
            for feature in features:
                geometry = feature['geometry']
                polygons = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
                prepared = []
                for polygon in polygons:
                    rings = [[((lon + 180) * 30, (90 - lat) * 30) for lon, lat in ring] for ring in polygon]
                    points = rings[0]
                    bounds = (min(p[0] for p in points), min(p[1] for p in points),
                              max(p[0] for p in points), max(p[1] for p in points))
                    prepared.append((rings, bounds))
                prepared_features.append(prepared)
            return prepared_features
        geographic_features = json.loads(GEOMETRY.read_text(encoding='utf-8'))['features']
        self.features = prepare_features(geographic_features)
        # Polar landmasses use a restrained ice treatment. Reference shadows
        # must not be mistaken for vegetation or warm rock at world scale.
        self.polar_ice = prepare_features([feature for feature in geographic_features
          if feature['properties']['code'] in ('GRL', 'ATA')])
        physical = json.loads(PHYSICAL.read_text(encoding='utf-8'))['features']
        self.mountains = prepare_features([f for f in physical if f['properties']['FEATURECLA'] == 'Range/mtn'])
        self.plateaus = prepare_features([f for f in physical if f['properties']['FEATURECLA'] == 'Plateau'])
        self.deserts = prepare_features([f for f in physical if f['properties']['FEATURECLA'] == 'Desert'])
        # Named mountain/plateau locations are source geometry, not authored coordinates.
        Image.MAX_IMAGE_PIXELS = 70_000_000
        with zipfile.ZipFile(REFERENCE) as archive, Image.open(io.BytesIO(archive.read('NE2_50M_LC_SR_W.tif'))) as source:
            coarse = source.resize((2160, 1080), Image.Resampling.BOX)
            self.reference = np.asarray(coarse, dtype=np.float32)
            gray = coarse.convert('L')
            self.relief = np.abs(np.asarray(gray, dtype=np.float32)
                                 - np.asarray(gray.filter(ImageFilter.GaussianBlur(3)), dtype=np.float32))
        with Image.open(OCEAN_ART) as source:
            self.ocean_art = np.asarray(source.convert('RGB'), dtype=np.float32)
        self.ocean_average = self.ocean_art.mean(axis=(0, 1))

    def paint_ocean(self, x, y, mask):
        # Continuous, low-contrast blue paint replaces the former three large
        # quantized patches. Texture coordinates are anchored to the world so
        # coast tiles share the same paint, even when prepared separately.
        broad = noise(x, y, 360, 92) - .5
        brush = noise(x, y * 2.3, 31, 193) - .5
        color = np.zeros((*np.broadcast_shapes(x.shape, y.shape), 3), dtype=np.float32)
        color[:] = rgb(PALETTE['ocean'][0])
        color += broad[..., None] * [3, 5, 6] + brush[..., None] * [1, 2, 2]
        height, width = self.ocean_art.shape[:2]
        sample = self.ocean_art[mirror_indices(y, height), mirror_indices(x, width)]
        # Use the original drawn water texture while keeping large-scale
        # water calm; its art is not a source of bathymetric/geographic data.
        color += np.clip(sample - self.ocean_average, -18, 18) * .55
        # Blurred geographic coverage gives a narrow, soft shelf without the
        # square max-filter rings. Mixing radii varies its width organically.
        near = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.6)), dtype=np.float32) / 255
        outer = np.asarray(mask.filter(ImageFilter.GaussianBlur(3.7)), dtype=np.float32) / 255
        coast_shape = noise(x, y, 29, 213)
        weight = np.clip((near * .85 + outer * .25) * (.85 + coast_shape * .3), 0, 1) ** .76
        shelf = np.asarray(rgb(PALETTE['shelf'][0]), dtype=np.float32)
        color = color * (1 - weight[..., None]) + shelf * weight[..., None]
        return Image.fromarray(np.clip(np.rint(color), 0, 255).astype(np.uint8), 'RGB')

    def landmask(self, x0, y0, width, height, features=None):
        mask = Image.new('L', (width, height))
        for polygons in self.features if features is None else features:
            for shift in (-WORLD_W, 0, WORLD_W):
                visible = [(rings, bounds) for rings, bounds in polygons
                           if bounds[0] + shift <= x0 + width and bounds[2] + shift >= x0
                           and bounds[1] <= y0 + height and bounds[3] >= y0]
                if not visible:
                    continue
                feature_mask = Image.new('L', (width, height))
                draw = ImageDraw.Draw(feature_mask)
                for rings, _ in visible:
                    for index, ring in enumerate(rings):
                        draw.polygon([(x + shift - x0, y - y0) for x, y in ring], fill=255 if index == 0 else 0)
                mask = ImageChops.lighter(mask, feature_mask)
        return mask

    def sample(self, field, x, y):
        fx = np.mod(x, WORLD_W) / 5
        fy = np.clip(y / 5, 0, 1078.999)
        ix, iy = np.floor(fx).astype(int), np.floor(fy).astype(int)
        sx, sy = fx - ix, fy - iy
        if field.ndim == 3:
            sx, sy = sx[..., None], sy[..., None]
        return ((field[iy, ix] * (1 - sx) + field[iy, (ix + 1) % 2160] * sx) * (1 - sy)
                + (field[iy + 1, ix] * (1 - sx) + field[iy + 1, (ix + 1) % 2160] * sx) * sy)

    def render(self, x0, y0, width=TILE, height=TILE):
        left, top = x0 - PAD, y0 - PAD
        w, h = width + PAD * 2, height + PAD * 2
        x = np.arange(left, left + w, dtype=np.float32)[None, :]
        y = np.arange(top, top + h, dtype=np.float32)[:, None]
        broad = noise(x, y, 43, 4)
        clusters = noise(x, y, 12, 9)
        detail = noise(x, y, 3, 27)
        grain = hash_grid(x, y, 33)
        reference = self.sample(self.reference, x, y)
        relief = self.sample(self.relief, x, y)
        red, green, blue = (reference[..., i] for i in range(3))
        mask = self.landmask(left, top, w, h)
        mountain_weight = np.asarray(self.landmask(left, top, w, h, self.mountains).filter(ImageFilter.GaussianBlur(5)), dtype=np.float32) / 255
        plateau_weight = np.asarray(self.landmask(left, top, w, h, self.plateaus).filter(ImageFilter.GaussianBlur(12)), dtype=np.float32) / 255
        land = np.asarray(mask) > 0
        polar_ice = np.asarray(self.landmask(left, top, w, h, self.polar_ice)) > 0
        desert_regions = np.asarray(self.landmask(left, top, w, h, self.deserts)) > 0
        latitude = np.abs(90 - y / 30)
        # Bright sand/salt is not evidence of cold. Named physical deserts
        # override ambiguous reference colors; these remain authoring classes,
        # not an asserted climate or seasonal snow dataset.
        bright = (red > 222) & (green > 222) & (blue > 216)
        desert = (((red > 210) & (green > 170) & (red - blue > 20)
                   & (latitude > 18) & (green - red < 10)) | desert_regions) & ~polar_ice
        snow = bright & ((latitude >= 55) | (mountain_weight > .45)) & ~desert
        snow |= polar_ice
        dry = (red > 192) & (green > 172) & (red - green < 17) & (red - blue > 20)
        rock = (red - green > 15) & (red > 163) & (red - blue > 25) & (relief > 4) & ~dry & ~snow & ~desert
        wetness = green - red + (broad - .5) * 17
        wooded = ((wetness > 23) | ((wetness > 11) & (latitude > 43))) & ~dry & ~rock & ~snow & ~desert
        interior = np.asarray(mask.filter(ImageFilter.MinFilter(9))) > 0
        colors = np.asarray([rgb(c) for c in PALETTE['grass']], dtype=np.uint8)
        bands = np.clip((broad * 2.3 + clusters * .9 + detail * .35).astype(int), 0, 3)
        land_rgb = colors[bands]
        forest_colors = np.asarray([rgb(c) for c in PALETTE['forest'][:4]], dtype=np.uint8)
        land_rgb[wooded] = forest_colors[bands[wooded]]
        dry_colors = np.asarray([rgb(c) for c in PALETTE['dry']], dtype=np.uint8)
        land_rgb[dry] = dry_colors[bands[dry]]
        desert_colors = np.asarray([rgb(c) for c in PALETTE['desert']], dtype=np.uint8)
        land_rgb[desert] = desert_colors[bands[desert]]
        rock_colors = np.asarray([rgb(c) for c in PALETTE['rock']], dtype=np.uint8)
        land_rgb[rock] = rock_colors[bands[rock]]
        land_rgb[snow] = np.asarray([[192, 209, 207], [211, 224, 215], [233, 238, 219], [245, 243, 225]], dtype=np.uint8)[bands[snow]]
        # Sparse grouped grain gives ground material, not photographic noise.
        flecks = (grain > .965) & (detail > .45) & ~snow
        land_rgb[flecks] = np.minimum(land_rgb[flecks].astype(int) + [7, 8, 2], 255).astype(np.uint8)
        painted = Image.fromarray(land_rgb, 'RGB')
        draw = ImageDraw.Draw(painted)
        peak_mask = Image.new('L', (w, h))
        peak_draw = ImageDraw.Draw(peak_mask)
        snow_cap_mask = Image.new('L', (w, h))
        snow_cap_draw = ImageDraw.Draw(snow_cap_mask)
        # Small stepped hills/peaks. These are symbolic depth cues derived from
        # color classes, not an elevation measurement or a claimed real DEM.
        for gy in range(math.floor(top / 13), math.ceil((top + h) / 13)):
            for gx in range(math.floor(left / 13), math.ceil((left + w) / 13)):
                chance = float(hash_grid(gx, gy, 65))
                px = gx * 13 - left + int(float(hash_grid(gx, gy, 67)) * 12)
                py = gy * 13 - top + int(float(hash_grid(gx, gy, 66)) * 12)
                if not (12 <= px < w - 12 and 20 <= py < h - 10 and interior[py, px]):
                    continue
                mountainous = bool((mountain_weight[py, px] > .45 or rock[py, px] or snow[py, px])
                                   and not polar_ice[py, px])
                if mountainous and chance > .68:
                    tall = 10 + int(float(hash_grid(gx, gy, 68)) * 11)
                    spread = 10 + int(float(hash_grid(gx, gy, 69)) * 8)
                    silhouette = [(px-spread,py+3),(px-5,py-tall//2),(px+1,py-tall),
                                  (px+4,py-tall+4),(px+spread,py+4)]
                    lit_face = [(px-spread,py),(px-6,py-tall//2),(px-3,py-tall//2-2),
                                (px,py-tall),(px+1,py-5),(px+spread-2,py+1)]
                    shaded_face = [(px,py-tall),(px+3,py-tall+3),(px+5,py-7),
                                   (px+spread,py),(px+1,py-5)]
                    crease = [(px-5,py-3),(px-3,py-6),(px-3,py-8)]
                    peak_draw.polygon(silhouette, fill=255)
                    warm_rock = bool(desert[py, px] or dry[py, px])
                    outline = (103,77,49) if warm_rock else (41,64,46)
                    draw.polygon(silhouette, fill=outline)
                    lit = (191,153,96) if warm_rock else ((126,150,98) if wooded[py, px] else (147,153,117))
                    shaded = (141,106,66) if warm_rock else ((58,89,58) if wooded[py, px] else (84,103,78))
                    draw.polygon(lit_face, fill=lit)
                    draw.polygon(shaded_face, fill=shaded)
                    if snow[py, px]:
                        cap = [(px-3,py-tall+5),(px,py-tall),(px+3,py-tall+4),(px+1,py-tall+3)]
                        draw.polygon(cap, fill=(224,229,207))
                        snow_cap_draw.polygon(cap, fill=255)
                    draw.line(crease, fill=(218,185,123) if warm_rock else (163,173,132), width=1)
        # Original miniature canopy sprites, jittered on a world-space grid.
        # Their shadows and highlights remain consistent across every tile.
        peaks = np.asarray(peak_mask) > 0
        for gy in range(math.floor(top / 6), math.ceil((top + h) / 6)):
            for gx in range(math.floor(left / 6), math.ceil((left + w) / 6)):
                chance = float(hash_grid(gx, gy, 81))
                px = gx * 6 - left + int(float(hash_grid(gx, gy, 83)) * 6)
                py = gy * 6 - top + int(float(hash_grid(gx, gy, 82)) * 6)
                if not (5 <= px < w - 6 and 7 <= py < h - 7 and interior[py, px]):
                    continue
                density = .82 if wooded[py, px] else .11
                if chance > density or clusters[py, px] < (.27 if wooded[py, px] else .65) or desert[py, px] or rock[py, px] or snow[py, px] or peaks[py, px]:
                    continue
                draw.polygon([(px,py+1),(px+6,py+1),(px+7,py+3),(px+2,py+4)], fill=(31,64,42))
                draw.rectangle((px+2,py+1,px+2,py+3), fill=(100,78,43))
                radius = 3 + int(float(hash_grid(gx, gy, 84)) * 3)
                draw.ellipse((px-radius,py-radius,px+radius,py+2), fill=(30,72+int(chance*13),40))
                draw.ellipse((px-radius,py-radius-2,px+radius-2,py), fill=(62+int(chance*22),111+int(chance*19),48))
                draw.line((px-radius+2,py-radius,px,py-radius-1), fill=(128,163,73))
        water = self.paint_ocean(x, y, mask)
        # One-pixel beaches remain inside the exact geographic landmask.
        eroded = np.asarray(mask.filter(ImageFilter.MinFilter(3))) > 0
        beach = (land & ~eroded & ~snow & (noise(x, y, 27, 216) > .39)
                 & (mountain_weight < .6))
        painted_rgb = np.asarray(painted).copy()
        # A cap may originate outside a desert while a few pixels extend
        # over its boundary. Clip only that snow detail, not adjacent relief.
        arid_snow_caps = desert & (np.asarray(snow_cap_mask) > 0)
        painted_rgb[arid_snow_caps] = desert_colors[bands[arid_snow_caps]]
        # Authored stepped light over the new paint, constrained by source
        # mountain/plateau areas. No raster source colors are copied here.
        slope = noise(x-3,y-4,31,177) - noise(x+3,y+4,31,177)
        strength = np.clip(.16 + mountain_weight * 1.1 + plateau_weight * .95 + relief / 35, 0, 1.6)
        steps = np.clip(np.round(slope * 32), -3, 3) * strength
        painted_rgb = np.clip(painted_rgb.astype(np.float32) + steps[...,None] * [7,8,4],0,255).astype(np.uint8)
        painted_rgb[beach] = rgb('#cdbb89')
        # Final cold-white paint also masks the edges of neighboring canopy
        # sprites, keeping ice free of green specks. Broad blue shadows are
        # illustrative surface shading, not a measured ice/snow coverage map.
        ice_bands = np.clip((noise(x, y, 91, 214) * 3.6).astype(int), 0, 3)
        ice_colors = np.asarray([[218,231,239],[231,240,245],[241,247,250],[248,251,252]], dtype=np.uint8)
        painted_rgb[polar_ice] = ice_colors[ice_bands[polar_ice]]
        painted = Image.fromarray(painted_rgb, 'RGB')
        composed = Image.composite(painted, water, mask)
        return composed.crop((PAD, PAD, PAD + width, PAD + height))

def prepare(preview: bool, preview_desert: bool = False, refresh_tile: str | None = None):
    started = time.perf_counter()
    painter = Painter()
    if preview or preview_desert:
        destination = ROOT / ('.local/desert-review.png' if preview_desert else '.local/pixel-terrain-preview.png')
        destination.parent.mkdir(parents=True, exist_ok=True)
        if preview_desert:
            painter.render(160 * 30, 55 * 30, 40 * 30, 25 * 30).save(destination, optimize=True)
        else:
            painter.render(4 * TILE, 3 * TILE).save(destination, optimize=True)
        print(json.dumps({'preview': str(destination), 'bounds': [-20,10,20,35] if preview_desert else [-60,-30,-30,0],
                          'pixels': [1200,750] if preview_desert else [900,900], 'seconds': round(time.perf_counter()-started,2)}))
        return
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / 'tiles').mkdir(parents=True, exist_ok=True)
    if refresh_tile:
        previous = json.loads((OUTPUT / 'terrain.json').read_text(encoding='utf-8'))
        for tile in previous['detail']['tiles']:
            if tile['id'] != refresh_tile and digest(OUTPUT / tile['file']) != tile['sha256']:
                raise SystemExit(f'Existing tile differs from its recorded hash: {tile["id"]}')
    world = Image.new('RGB', (WORLD_W,WORLD_H))
    tiles = []
    for row in range(6):
        for column in range(12):
            tile_id = f'r{row}-c{column}'
            relative = f'tiles/r{row}-c{column}.png'
            destination = OUTPUT / relative
            if not refresh_tile or tile_id == refresh_tile:
                image = painter.render(column*TILE,row*TILE)
                image.save(destination, optimize=True)
                print(f'painted {tile_id}',flush=True)
            else:
                with Image.open(destination) as source:
                    if source.size != (TILE,TILE) or source.mode != 'RGB':
                        raise SystemExit(f'Existing tile has invalid dimensions or mode: {tile_id}')
                    image = source.copy()
            world.paste(image,(column*TILE,row*TILE))
            west,north = -180+column*30,90-row*30
            tiles.append({'id':f'r{row}-c{column}','file':relative,'bounds':[west,north-30,west+30,north],
                          'width':900,'height':900,'sha256':digest(destination)})
    base = OUTPUT / 'pixel-base-map.png'
    world.resize((2048,1024),Image.Resampling.NEAREST).save(base,optimize=True)
    metadata = {'schemaVersion':1,'projection':'equirectangular',
      'credit':'Original procedural pixel artwork for Atlas of Influence; geographic landmask Made with Natural Earth',
      'sourceVersion':'Atlas original procedural pixel terrain v1; Natural Earth geography v5.1.2',
      'sourceUrl':GEOGRAPHY_URL,'sourceSha256':GEOGRAPHY_SOURCE_SHA,
      'preparedWith':f'Python {platform.python_version()}, Pillow {pillow_version}, NumPy {np.__version__}',
      'method':{'script':'tools/prepare-pixel-terrain.py','scriptSha256':digest(Path(__file__)),'seed':SEED,'palette':PALETTE,
        'geography':{'file':'assets/maps/generated/world-detail.json','sha256':GEOMETRY_SHA},
        'referenceClassification':{'url':'https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_LC_SR_W.zip',
          'sourceVersion':'Natural Earth II 2.0.0','archiveSha256':REFERENCE_SHA,'referenceGrid':[2160,1080],
          'method':'Coarse biome/brightness-contrast classes only; source pixels are never composited as background'},
        'physicalRanges':{'url':PHYSICAL_URL,'sha256':PHYSICAL_SHA,
          'classes':['Range/mtn','Plateau','Desert'],'method':'Actual named region masks; mountain sprites and height cues remain illustrative'},
        'surfaceClassification':{'snow':'Bright reference class only at absolute latitude >=55 or within named mountain ranges, excluding named/color-classified deserts; polar landmass treatment is preserved',
          'aridRelief':'Named Desert regions and warm dry reference classes use warm sand/rock peaks; snow caps from neighbouring peaks are clipped by the arid mask; authoring heuristics, not measured climate'},
        'heightMeaning':'Symbolic sprite shading inferred from color classes, not measured elevation',
        'oceanTexture':{'path':'assets/art/miniatures/ocean-water-v1.png','sha256':OCEAN_ART_SHA,
          'dimensions':[1254,1254],'repeat':'World-anchored mirrored repeat; reflected indices, period 2W by 2H; one source pixel per detail pixel',
          'centeredRgbClamp':18,'strength':.55,
          'method':'Original drawn water artwork; subtle continuous blue variation and a softly blended geographic coast; no bathymetric data'},
        'polarIce':'Greenland and Antarctica use a cold-white illustrative landmass treatment with no vegetation; not measured seasonal snow cover',
        'styleReference':{'file':'assets/art/concepts/pixel-miniature-cities-v1.png',
          'sha256':'524b0939770a56086976b805959abe80947e4c86d835a87cc7d01b720d1c120b',
          'use':'Visual direction only; no generated concept pixels are copied or resampled'},
        'pixelPitch':{'detailPixelsPerDegree':30,'baseResampling':'nearest'},
        'buildingsIncluded':False},
      'base':{'file':base.name,'bounds':[-180,-90,180,90],'width':2048,'height':1024,'sha256':digest(base)},
      'detail':{'minZoom':2,'maxResidentTiles':8,'tiles':tiles}}
    (OUTPUT/'terrain.json').write_text(json.dumps(metadata,separators=(',',':'))+'\n',encoding='utf-8')
    # Publish the index last so it never points to detail files still being copied.
    for relative in [base.name]+[tile['file'] for tile in tiles]+['terrain.json']:
        destination = PUBLIC/relative
        destination.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(OUTPUT/relative,destination)
    print(json.dumps({'base':[2048,1024],'tiles':len(tiles),'seed':SEED,
                      'seconds':round(time.perf_counter()-started,2)}))

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview',action='store_true',help='Paint only the Brazil/Santos review sample, without publishing terrain')
    parser.add_argument('--preview-desert',action='store_true',help='Paint only the Sahara/Mauritania/Mali review sample, without publishing terrain')
    parser.add_argument('--refresh-tile',choices=[f'r{row}-c{column}' for row in range(6) for column in range(12)],
                        help='Rerender one complete tile, validate the other recorded tiles, rebuild the base and publish updated metadata')
    options = parser.parse_args()
    prepare(options.preview, options.preview_desert, options.refresh_tile)
