"""A small GLB writer. Geometry is authored Z-up facing -Y and stored Y-up facing +Z."""
import json
import struct

import numpy as np


def yup(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def quat(x, y, z):
    """Degrees around the stored axes: x nods, y turns, z tilts."""
    x, y, z = np.radians([x, y, z]) / 2
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz]


class Glb:
    def __init__(self, name):
        self.bin = bytearray()
        self.doc = dict(
            asset=dict(version='2.0', generator='Slopless character builder'),
            scene=0, scenes=[dict(name=name, nodes=[0])],
            nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[],
            images=[], textures=[], animations=[],
            samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)],
        )

    def view(self, data, target=None):
        self.bin += b'\0' * (-len(self.bin) % 4)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data))
        if target:
            v['target'] = target
        self.bin += data
        self.doc['bufferViews'].append(v)
        return len(self.doc['bufferViews']) - 1

    def accessor(self, a, kind, code, target=None, normalized=False, bounds=False):
        types = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
        a = np.ascontiguousarray(a, types[code])
        acc = dict(bufferView=self.view(a.tobytes(), target), componentType=code, count=len(a), type=kind)
        if normalized:
            acc['normalized'] = True
        if bounds:
            acc['min'] = np.atleast_1d(a.min(0)).tolist()
            acc['max'] = np.atleast_1d(a.max(0)).tolist()
        self.doc['accessors'].append(acc)
        return len(self.doc['accessors']) - 1

    def texture(self, path):
        with open(path, 'rb') as f:
            view = self.view(f.read())
        self.doc['images'].append(dict(bufferView=view, mimeType='image/jpeg'))
        self.doc['textures'].append(dict(source=len(self.doc['images']) - 1, sampler=0))
        return len(self.doc['textures']) - 1

    def material(self, **m):
        self.doc['materials'].append(m)
        return len(self.doc['materials']) - 1

    def primitive(self, mesh, material):
        at = dict(
            POSITION=self.accessor(yup(mesh.v), 'VEC3', 5126, 34962, bounds=True),
            NORMAL=self.accessor(yup(mesh.n), 'VEC3', 5126, 34962),
        )
        rgba = np.c_[linear(np.clip(mesh.c, 0, 1)), np.ones(len(mesh.v))]
        at['COLOR_0'] = self.accessor(np.round(rgba * 65535), 'VEC4', 5123, 34962, normalized=True)
        if mesh.uv is not None:
            at['TEXCOORD_0'] = self.accessor(mesh.uv, 'VEC2', 5126, 34962)
        if mesh.w is not None:
            joints = np.argsort(-mesh.w, axis=1)[:, :4]
            weights = np.take_along_axis(mesh.w, joints, 1)
            weights = weights / weights.sum(1, keepdims=True)
            at['JOINTS_0'] = self.accessor(np.where(weights > 0, joints, 0), 'VEC4', 5121, 34962)
            at['WEIGHTS_0'] = self.accessor(weights, 'VEC4', 5126, 34962)
        return dict(attributes=at, material=material,
                    indices=self.accessor(mesh.f.reshape(-1), 'SCALAR', 5125, 34963))

    def skin(self, joints, positions):
        """Joints rest unturned, so undoing one is only a shift."""
        undo = np.tile(np.eye(4), (len(joints), 1, 1))
        undo[:, 3, :3] = -np.asarray(positions)
        self.doc.setdefault('skins', []).append(
            dict(joints=joints, inverseBindMatrices=self.accessor(undo.reshape(-1, 16), 'MAT4', 5126)))
        return len(self.doc['skins']) - 1

    def save(self, path):
        self.bin += b'\0' * (-len(self.bin) % 4)
        self.doc['buffers'] = [dict(byteLength=len(self.bin))]
        text = json.dumps(self.doc, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(self.bin)))
            f.write(struct.pack('<I4s', len(text), b'JSON') + text)
            f.write(struct.pack('<I4s', len(self.bin), b'BIN\0') + self.bin)
