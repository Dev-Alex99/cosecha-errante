/**
 * What Pixi can do and this game never asks for, whatever the machine: each group says why nobody gets there. What only
 * some machines run (WebGL 1, a context that is lost, few units for textures, a shader that the card refuses) is not here,
 * although it is never seen in the ones of this project.
 *
 * By file, its methods. In the build and in `pnpm dev` each of them throws, and says its name. To take one back, take it out of here.
 */
export interface Group {
  why: string;
  files: Readonly<Record<string, readonly string[]>>;
}

export const UNREACHABLE: readonly Group[] = [
  {
    why: 'Depth, stencils and several pictures at once: only for a target that asks for them, and ours have one of colour.',
    files: {
      'rendering/renderers/gl/renderTarget/GlRenderTargetAdaptor.mjs': [
        'copyDepthTexture',
        '_setDrawBuffers',
        '_getDrawBuffers',
        '_clearEachAttachment',
        '_attachMsaaDepthStencil',
        '_attachDepthStencilTexture',
        '_getDepthStencilAttachmentPoint',
        '_initDepth',
        '_initStencil',
        '_resizeStencil',
      ],
      'rendering/renderers/shared/renderTarget/RenderTargetSystem.mjs': ['copyDepthTexture', 'ensureDepthStencil'],
      'rendering/renderers/shared/renderTarget/RenderTarget.mjs': [
        'ensureDepthStencilTexture',
        '_createDepthStencilTexture',
      ],
    },
  },
  {
    why: 'Pictures taken back from the card, and its own smoothing of a texture: the game only draws, and never asks for `antialias`.',
    files: {
      'rendering/renderers/gl/renderTarget/GlRenderTargetAdaptor.mjs': ['copyToTexture'],
      'rendering/renderers/shared/renderTarget/RenderTargetSystem.mjs': ['copyToTexture'],
      'rendering/renderers/gl/texture/GlTextureSystem.mjs': ['getMsaaRenderBuffer', 'generateCanvas', 'getPixels'],
    },
  },
  {
    why: 'Textures in three dimensions or with six faces: all of them here are flat.',
    files: {
      'rendering/renderers/gl/texture/GlTextureSystem.mjs': ['_initEmptyTexture3D', '_initEmptyTextureCube'],
    },
  },
  {
    why: 'Masks and filters: what draws them was already out.',
    files: {
      'scene/container/container-mixins/effectsMixin.mjs': [
        'addEffect',
        'removeEffect',
        'mask',
        'setMask',
        'filters',
        'filterArea',
      ],
      'rendering/renderers/shared/blendModes/BlendModePipe.mjs': [
        '_beginAdvancedBlendMode',
        '_ensureFilterEffect',
        '_endAdvancedBlendMode',
      ],
    },
  },
  {
    why: 'A container kept as a picture, and the textures that are borrowed for that: only `cacheAsTexture` starts it.',
    files: {
      'scene/container/container-mixins/cacheAsTextureMixin.mjs': [
        'cacheAsTexture',
        'updateCacheTexture',
        'cacheAsBitmap',
      ],
      'scene/container/RenderGroup.mjs': ['enableCacheAsTexture', 'updateCacheTexture'],
      'scene/container/RenderGroupPipe.mjs': ['_addRenderableCacheAsTexture', '_executeCacheAsTexture'],
      'rendering/renderers/shared/texture/TexturePool.mjs': [
        'getOptimalTexture',
        'getAlignedTexture',
        'getSameSizeTexture',
        '_getTexture',
      ],
    },
  },
  {
    why: 'How much room something takes and what is under a point: the game knows where everything is, and Pixi has no events here.',
    files: {
      'scene/container/container-mixins/measureMixin.mjs': ['getLocalBounds', 'getBounds'],
      'scene/container/container-mixins/getFastGlobalBoundsMixin.mjs': [
        'getFastGlobalBounds',
        '_getGlobalBoundsRecursive',
      ],
      'scene/container/bounds/Bounds.mjs': ['addFrame', 'addBoundsMask', 'applyMatrix', 'addVertexData', 'fitBounds'],
      'scene/mesh/shared/Mesh.mjs': ['containsPoint'],
      'scene/sprite-tiling/TilingSprite.mjs': ['containsPoint'],
      'scene/view/ViewContainer.mjs': ['containsPoint'],
      'maths/shapes/Rectangle.mjs': ['strokeContains', 'intersects', 'enlarge', 'containsRect'],
    },
  },
  {
    why: 'From one place to another and back, and what is inherited from above: everything is in units of the world.',
    files: {
      'scene/container/container-mixins/toLocalGlobalMixin.mjs': ['getGlobalPosition', 'toGlobal', 'toLocal'],
      'scene/container/container-mixins/getGlobalMixin.mjs': ['getGlobalAlpha', 'getGlobalTransform', 'getGlobalTint'],
      'scene/container/Container.mjs': ['updateTransform', 'setFromMatrix'],
      'maths/matrix/Matrix.mjs': ['decompose', 'applyInverse'],
    },
  },
  {
    why: 'Children by their name, or that change places: each one is kept by whoever made it, and its layer puts it in order.',
    files: {
      'scene/container/container-mixins/findMixin.mjs': ['getChildByName', 'getChildByLabel', 'getChildrenByLabel'],
      'scene/container/container-mixins/childrenHelperMixin.mjs': [
        'swapChildren',
        'reparentChild',
        'reparentChildAt',
        'replaceChild',
      ],
    },
  },
  {
    why: 'Colours in ways that only text, filters and other ways of drawing ask for.',
    files: {
      'color/Color.mjs': ['toHexa', 'toRgbaString', 'premultiply', 'toPremultiplied', 'toLittleEndianNumber'],
    },
  },
  {
    why: 'Blocks of uniforms, whose system is out too (pixi.ts): no shader of this game has one.',
    files: {
      'rendering/renderers/gl/shader/GlShaderSystem.mjs': ['bindUniformBlock'],
    },
  },
];

/** Classes that the game may not name, as the lint says: of these, a name that the rest of the page also uses can be left out. */
export const UNNAMED: readonly string[] = ['TexturePool'];
