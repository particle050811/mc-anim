// 手书画布的全屏着色器（后期.ts 按顺序跑）。辅助图 tAux：x 纵深（0 = 天空），y 物体号 + 描边粗细 × 0.9，zw 视图空间法线。
import { fogGlsl, maxLamps } from './受光.ts';

export const quadVertex = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const auxGlsl = /* glsl */ `
precision highp float;
uniform sampler2D tAux;
uniform vec2 uTan; // 半个视角的正切（横、竖）
vec4 auxAt( ivec2 p ) { return texelFetch( tAux, clamp( p, ivec2( 0 ), textureSize( tAux, 0 ) - 1 ), 0 ); }
vec3 octDecode( vec2 e ) { vec3 n = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) ); if ( n.z < 0.0 ) n.xy = ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : - 1.0, n.y >= 0.0 ? 1.0 : - 1.0 ); return normalize( n ); }
vec3 rayAt( vec2 p ) { vec2 s = p / vec2( textureSize( tAux, 0 ) ) * 2.0 - 1.0; return vec3( s * uTan, - 1.0 ); }
float groupOf( float y ) { return floor( y + 0.02 ); }
float weightOf( float y ) { return clamp( ( y - groupOf( y ) ) / 0.9, 0.0, 1.0 ); }`;

/** 描边种子：近的一侧、挨着断崖的那一圈像素（纵深，物体号 + 粗细）。同一物体按自己的平面外推比，斜着的地面不会误判 */
export const seedShader = /* glsl */ `${auxGlsl}
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy );
  vec4 c = auxAt( p );
  gl_FragColor = vec4( 0.0 );
  if ( c.x <= 0.0 || weightOf( c.y ) < 0.01 ) return;
  vec3 n = octDecode( c.zw );
  vec3 pos = rayAt( vec2( p ) + 0.5 ) * c.x;
  float plane = dot( n, pos );
  float g = groupOf( c.y );
  bool edge = false;
  for ( int i = 0; i < 4; i ++ ) {
    ivec2 o = i == 0 ? ivec2( 1, 0 ) : i == 1 ? ivec2( - 1, 0 ) : i == 2 ? ivec2( 0, 1 ) : ivec2( 0, - 1 );
    vec4 q = auxAt( p + o );
    if ( q.x <= 0.0 ) { edge = true; continue; }
    if ( groupOf( q.y ) != g ) { if ( q.x > c.x ) edge = true; continue; }
    float along = dot( n, rayAt( vec2( p + o ) + 0.5 ) );
    float expect = abs( along ) > 0.02 ? plane / along : q.x;
    if ( expect <= 0.0 || expect > c.x * 1.6 ) expect = c.x;
    if ( q.x - expect > max( 0.22, c.x * 0.012 ) ) edge = true;
  }
  if ( edge ) gl_FragColor = vec4( c.x, c.y, 0.0, 0.0 );
}`;

/** 种子往四周撑开（先横后竖），近的压远的；竖的那遍顺便和本点比远近，出描边（r 粗线，g 面与面交界的细线） */
export const spreadShader = /* glsl */ `${auxGlsl}
uniform sampler2D tSeed; uniform float uRadius; uniform bool uFinal; uniform float uCrease;
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ), size = textureSize( tSeed, 0 );
  vec2 best = vec2( 0.0 );
  int R = int( ceil( uRadius ) );
  for ( int d = - R; d <= R; d ++ ) {
    ivec2 q = p + ( uFinal ? ivec2( 0, d ) : ivec2( d, 0 ) );
    if ( q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y ) continue;
    vec2 s = texelFetch( tSeed, q, 0 ).xy;
    if ( s.x <= 0.0 || float( abs( d ) ) > uRadius * weightOf( s.y ) ) continue;
    if ( best.x == 0.0 || s.x < best.x ) best = s;
  }
  if ( ! uFinal ) { gl_FragColor = vec4( best, 0.0, 0.0 ); return; }
  vec4 c = auxAt( p );
  float z = c.x > 0.0 ? c.x : 1e6;
  float g = groupOf( c.y );
  float ink = 0.0;
  if ( best.x > 0.0 ) ink = c.x > 0.0 && g == groupOf( best.y ) ? step( best.x + max( 0.2, best.x * 0.01 ), z ) : step( best.x * 1.0005, z );
  float line = 0.0;
  float w = weightOf( c.y );
  if ( uCrease > 0.0 && w > 0.01 && c.x > 0.0 ) {
    vec3 n = octDecode( c.zw );
    int r = max( 1, int( floor( uRadius * 0.16 * w + 0.5 ) ) );
    for ( int i = 0; i < 4; i ++ ) {
      ivec2 o = i == 0 ? ivec2( r, 0 ) : i == 1 ? ivec2( - r, 0 ) : i == 2 ? ivec2( 0, r ) : ivec2( 0, - r );
      vec4 q = auxAt( p + o );
      if ( q.x > 0.0 && groupOf( q.y ) == g && abs( q.x - c.x ) < max( 0.6, c.x * 0.03 ) ) line = max( line, smoothstep( 0.25, 0.5, 1.0 - dot( n, octDecode( q.zw ) ) ) );
    }
    line *= w;
  }
  gl_FragColor = vec4( ink, line, 0.0, 1.0 );
}`;

/** 接触遮蔽：半分辨率，照法线半球取 10 个点 */
export const occlusionShader = /* glsl */ `${auxGlsl}
uniform float uReach;
float hash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ) * 2;
  vec4 c = auxAt( p );
  gl_FragColor = vec4( 1.0 );
  if ( c.x <= 0.0 ) return;
  vec3 pos = rayAt( vec2( p ) + 0.5 ) * c.x, n = octDecode( c.zw );
  pos += n * c.x * 0.002;
  float reach = uReach * max( 1.0, c.x / 40.0 );
  float px = reach / ( c.x * uTan.y * 2.0 ) * float( textureSize( tAux, 0 ).y );
  px = min( px, 180.0 );
  if ( px < 2.0 ) return;
  float turn = hash( gl_FragCoord.xy ) * 6.2831853, occ = 0.0;
  for ( int i = 0; i < 10; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 10.0 ), a = float( i ) * 2.399963 + turn;
    ivec2 q = p + ivec2( vec2( cos( a ), sin( a ) ) * r * px );
    vec4 s = auxAt( q );
    if ( s.x <= 0.0 ) continue;
    vec3 d = rayAt( vec2( q ) + 0.5 ) * s.x - pos;
    float l = length( d );
    occ += max( dot( n, d / max( l, 1e-3 ) ) - 0.08, 0.0 ) * ( 1.0 - smoothstep( reach * 0.6, reach * 1.6, l ) );
  }
  gl_FragColor = vec4( clamp( 1.0 - occ / 10.0 * 2.4, 0.0, 1.0 ) );
}`;

/** 遮蔽去噪：4×4 盒，跨过深度断崖的不要 */
export const occlusionBlurShader = /* glsl */ `${auxGlsl}
uniform sampler2D tOcc;
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ), size = textureSize( tOcc, 0 );
  float z = auxAt( p * 2 ).x, sum = 0.0, w = 0.0;
  for ( int y = - 2; y <= 1; y ++ ) for ( int x = - 2; x <= 1; x ++ ) {
    ivec2 q = clamp( p + ivec2( x, y ), ivec2( 0 ), size - 1 );
    float k = abs( auxAt( q * 2 ).x - z ) < max( 0.3, z * 0.02 ) ? 1.0 : 0.0;
    sum += texelFetch( tOcc, q, 0 ).r * k; w += k;
  }
  gl_FragColor = vec4( w > 0.0 ? sum / w : 1.0 );
}`;

/** 合成：遮蔽 → 雾 → 风雪 → 描边。输出线性 HDR，alpha 存虚焦量（正 = 焦点后面，负 = 前面） */
export const composeShader = /* glsl */ `${auxGlsl}
${fogGlsl}
uniform sampler2D tColor; uniform sampler2D tOcc; uniform sampler2D tInk; uniform sampler2D tHalo;
uniform float uOcc; uniform vec3 uInk; uniform float uCrease; uniform float uHalo;
uniform mat3 uToWorld; uniform vec3 uEye; uniform vec3 uShade;
uniform vec4 uFocus; // 焦距、清楚的半深、远处虚焦系数、近处虚焦系数
uniform vec4 uStorm; // 浓度、横风、下落、条纹
uniform float uStormClear; // 这么近以内风雪淡，留出主体（米）
uniform vec3 uStormColor; uniform vec3 uStormRight; uniform float uSec;
uniform int hdLampN; uniform vec4 hdLampPos[ ${maxLamps} ]; uniform vec4 hdLamp[ ${maxLamps} ]; uniform float uLampGlow[ ${maxLamps} ];
float h21( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
// 风雪：离镜头由近到远十张帘子，每张是世界里的一片噪声顺着风斜着跑；挡在后面的东西照纵深被盖住。
// 一张帘子三层料：大团雪雾（阵风）、被风扯长的雪丝、方块雪粒。粒子在帘子的格子里错落着飞，不逐帧随机，连着看才不闪
vec4 stormAt( vec3 ray, float depth ) {
  vec3 col = vec3( 0.0 ); float T = 1.0;
  float slope = uStorm.z / max( abs( uStorm.y ), 1.0 );
  float dirX = uStorm.y < 0.0 ? - 1.0 : 1.0, len = sqrt( uStorm.y * uStorm.y + uStorm.z * uStorm.z );
  vec2 along = vec2( uStorm.y, - uStorm.z ) / max( len, 1e-3 ), across = vec2( - along.y, along.x );
  for ( int i = 0; i < 10; i ++ ) {
    float fi = float( i ), d = 3.2 * pow( 1.55, fi );
    float seen = smoothstep( d * 0.9, d * 1.1, depth );
    if ( seen <= 0.0 ) break;
    float thin = mix( 0.22, 1.0, smoothstep( uStormClear * 0.6, uStormClear * 1.1 + 0.01, d ) );
    vec3 p = uEye + ray * d;
    float speed = 0.8 + 0.45 * h21( vec2( fi, 3.0 ) );
    vec2 w = vec2( dot( p, uStormRight ), p.y );
    vec2 q = vec2( dot( w, along ) - len * speed * uSec, dot( w, across ) ) + fi * vec2( 37.0, 19.0 );
    float size = 1.0 + d * 0.045;
    q.y += 0.35 * size * sin( q.x / ( size * 4.0 ) + fi );
    float gust = vnoise( q / ( size * vec2( 11.0, 5.0 ) ) ) * 0.65 + vnoise( q / ( size * vec2( 4.2, 2.0 ) ) ) * 0.35;
    float silk = vnoise( q / ( size * vec2( 3.2, 0.13 ) ) ) * 0.6 + vnoise( q / ( size * vec2( 1.3, 0.07 ) ) + 31.0 ) * 0.4;
    float fog = smoothstep( 0.30, 0.80, gust );
    float a = uStorm.x * ( 0.05 + 0.26 * fog + uStorm.w * 0.30 * smoothstep( 0.55, 0.85, silk ) * ( 0.25 + fog ) );
    // 雪粒：帘子上每格一颗小方块，按风向拉长
    vec2 cell = q / ( size * vec2( 1.1, 0.42 ) ), id = floor( cell ), f = fract( cell );
    float k = h21( id );
    vec2 at = vec2( h21( id + 3.7 ), h21( id + 8.1 ) ) * vec2( 0.62, 0.7 ), box = vec2( 0.10 + 0.26 * k, 0.05 + 0.09 * k );
    float flake = step( 1.0 - 0.55 * min( uStorm.x, 1.2 ) * mix( 0.45, 1.0, thin ), h21( id + 5.5 ) ) * step( at.x, f.x ) * step( f.x, at.x + box.x ) * step( at.y, f.y ) * step( f.y, at.y + box.y );
    a = clamp( a * thin, 0.0, 0.9 ) * seen;
    col += T * a * uStormColor * ( 0.62 + 0.75 * fog );
    T *= 1.0 - a;
    float fk = flake * seen * 0.85;
    col += T * fk * uStormColor * 1.7;
    T *= 1.0 - fk;
  }
  return vec4( col, 1.0 - T );
}
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy );
  vec2 uv = gl_FragCoord.xy / vec2( textureSize( tColor, 0 ) );
  vec4 src = texelFetch( tColor, p, 0 );
  vec4 a = auxAt( p );
  bool sky = a.x <= 0.0;
  vec3 view = rayAt( gl_FragCoord.xy );
  float z = sky ? 4000.0 : a.x;
  float dist = z * length( view );
  vec3 ray = uToWorld * normalize( view );
  vec3 color = src.rgb;
  if ( ! sky ) {
    float occ = mix( 1.0, texture2D( tOcc, uv ).r, uOcc );
    color *= mix( vec3( 1.0 ), mix( uShade, vec3( 1.0 ), occ ) * occ, src.a );
    color = mix( color, hdFog, hdFogAmount( dist, uEye.y + ray.y * dist ) );
  }
  if ( uStorm.x > 0.0 ) {
    vec4 s = stormAt( ray, dist );
    color = color * ( 1.0 - s.a ) + s.rgb;
    // 灯把周围的雪雾照亮：点光沿视线的单次散射（解析式）
    for ( int i = 0; i < hdLampN; i ++ ) {
      if ( uLampGlow[ i ] <= 0.0 ) continue;
      vec3 q = uEye - hdLampPos[ i ].xyz;
      float b = dot( ray, q ), c = sqrt( max( dot( q, q ) - b * b, 0.05 ) );
      float t = min( dist, 400.0 );
      color += hdLamp[ i ].rgb * uLampGlow[ i ] * uStorm.x * 0.05 * ( atan( ( t + b ) / c ) - atan( b / c ) ) / c * min( hdLampPos[ i ].w * 0.25, 6.0 );
    }
  }
  // 描边：先压一圈柔的暗晕，再上线
  float halo = texture2D( tHalo, uv ).r;
  color *= 1.0 - uHalo * halo;
  vec2 ink = vec2( 0.0 );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    float k = ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 ) / 16.0;
    ink += texelFetch( tInk, clamp( p + ivec2( x, y ), ivec2( 0 ), textureSize( tInk, 0 ) - 1 ), 0 ).rg * k;
  }
  color = mix( color, uInk + color * 0.12, ink.g * uCrease );
  color = mix( color, uInk, ink.r );
  float off = z - uFocus.x;
  float blur = off > 0.0 ? smoothstep( uFocus.y, uFocus.y * 3.0 + 1.0, off ) * uFocus.z * clamp( off / z * 1.6, 0.0, 1.0 ) : - smoothstep( uFocus.y, uFocus.y * 2.0 + 0.5, - off ) * uFocus.w;
  // 描边落在后面的像素上，跟着前面那个东西一起清楚
  gl_FragColor = vec4( color, blur * ( 1.0 - smoothstep( 0.0, 0.4, ink.r ) ) );
}`;

/** 景深缩小：四分之一分辨率。rgb 预乘远处虚焦量，焦点里的角色不往背景里渗 */
export const focusDownShader = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform bool uNear;
void main() {
  vec2 px = 1.0 / vec2( textureSize( tSrc, 0 ) ), uv = gl_FragCoord.xy * 4.0 * px;
  vec4 sum = vec4( 0.0 );
  for ( int y = 0; y < 2; y ++ ) for ( int x = 0; x < 2; x ++ ) {
    vec4 c = texture2D( tSrc, uv + ( vec2( x, y ) * 2.0 - 1.0 ) * px );
    float k = uNear ? clamp( - c.a, 0.0, 1.0 ) : clamp( c.a, 0.0, 1.0 );
    k = uNear ? k : max( k, 0.0005 );
    sum += vec4( min( c.rgb, vec3( 12.0 ) ) * k, k );
  }
  gl_FragColor = sum * 0.25;
}`;

/** 可分离高斯（九次双线性取样），通用：景深、描边暗晕 */
export const gaussShader = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform vec2 uStep; uniform float uSigma; uniform vec2 uTarget; // uTarget：目标图的像素数，可以比源图小；步长按源图像素
void main() {
  vec2 uv = gl_FragCoord.xy / uTarget, s = uStep / vec2( textureSize( tSrc, 0 ) );
  vec4 sum = texture2D( tSrc, uv ); float w = 1.0;
  for ( int i = 1; i <= 8; i ++ ) {
    float x = float( i ) * 2.0 - 0.5, r = uSigma / 6.0;
    float k = exp( - 0.5 * ( x * x ) / 36.0 );
    sum += ( texture2D( tSrc, uv + s * x * r ) + texture2D( tSrc, uv - s * x * r ) ) * k; w += 2.0 * k;
  }
  gl_FragColor = sum / w;
}`;

export const focusShader = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform sampler2D tFar; uniform sampler2D tNear;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2( textureSize( tSrc, 0 ) );
  vec4 c = texelFetch( tSrc, ivec2( gl_FragCoord.xy ), 0 ), f = texture2D( tFar, uv ), n = texture2D( tNear, uv );
  vec3 color = mix( c.rgb, f.rgb / max( f.a, 1e-4 ), smoothstep( 0.0, 0.55, c.a ) );
  color = mix( color, n.rgb / max( n.a, 1e-4 ), smoothstep( 0.05, 0.6, n.a ) );
  gl_FragColor = vec4( color, 1.0 );
}`;

export const bloomDownShader = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform bool uFirst; uniform float uThreshold;
vec3 pre( vec3 c ) { if ( ! uFirst ) return c; c = min( c, vec3( 14.0 ) ); float l = max( c.r, max( c.g, c.b ) ); return c * smoothstep( uThreshold * 0.7, uThreshold * 1.5, l ); }
void main() {
  vec2 px = 1.0 / vec2( textureSize( tSrc, 0 ) ), uv = gl_FragCoord.xy * 2.0 * px;
  vec3 sum = pre( texture2D( tSrc, uv ).rgb ) * 4.0;
  sum += pre( texture2D( tSrc, uv + px * vec2( - 1.5, - 1.5 ) ).rgb ) + pre( texture2D( tSrc, uv + px * vec2( 1.5, - 1.5 ) ).rgb ) + pre( texture2D( tSrc, uv + px * vec2( - 1.5, 1.5 ) ).rgb ) + pre( texture2D( tSrc, uv + px * vec2( 1.5, 1.5 ) ).rgb );
  gl_FragColor = vec4( sum / 8.0, 1.0 );
}`;

export const bloomUpShader = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform sampler2D tSmall; uniform float uMix;
void main() {
  vec2 px = 1.0 / vec2( textureSize( tSmall, 0 ) ), uv = gl_FragCoord.xy / vec2( textureSize( tSrc, 0 ) );
  vec3 s = vec3( 0.0 );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) s += texture2D( tSmall, uv + vec2( x, y ) * px ).rgb * ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 ) / 16.0;
  gl_FragColor = vec4( mix( texelFetch( tSrc, ivec2( gl_FragCoord.xy ), 0 ).rgb, s, uMix ), 1.0 );
}`;

/** 出片：泛光 → 曝光 → 软切顶（各通道分开切，橙色过曝先变黄再变白，同参考片）→ 反差、饱和、偏色、暗角 → 闪白、压黑、冲击帧 */
export const gradeShader = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform sampler2D tBloom;
uniform vec3 uBloom; uniform float uExposure; uniform float uContrast; uniform float uSaturation;
uniform vec3 uShadowTint; uniform vec3 uLightTint; uniform float uVignette; uniform float uAberration; uniform float uBlack;
uniform vec4 uRays; uniform vec4 uRaysColor; // 汇聚点 xy、里圈半径、种子；颜色、量
uniform vec4 uFlash; uniform vec4 uImpact; uniform vec3 uImpactLight; uniform vec3 uImpactDark; uniform float uAspect;
vec3 toSrgb( vec3 c ) { return mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) ); }
float rh( float x ) { return fract( sin( x * 127.1 + uRays.w * 17.3 ) * 43758.5453 ); }
// 速度线：绕汇聚点分 150 份，每份一根从边上往里收尖的线
float raysAt( vec2 uv ) {
  vec2 d = ( uv - uRays.xy ) * vec2( uAspect, 1.0 );
  float r = length( d ), a = atan( d.y, d.x ) / 6.2831853 * 150.0;
  float line = 0.0;
  for ( int i = - 1; i <= 1; i ++ ) {
    float id = mod( floor( a ) + float( i ), 150.0 );
    if ( rh( id ) < 0.42 ) continue;
    float start = uRays.z * ( 0.75 + 0.9 * rh( id + 0.37 ) );
    float width = ( 0.10 + 0.42 * rh( id + 0.71 ) ) * smoothstep( start, start + 0.75, r );
    float off = abs( a - floor( a ) - float( i ) - 0.5 - 0.6 * ( rh( id + 0.13 ) - 0.5 ) );
    float soft = 150.0 / 6.2831853 / max( r, 0.05 ) / float( textureSize( tSrc, 0 ).y ) * 1.2;
    line = max( line, smoothstep( width + soft, width - soft, off ) * step( start, r ) );
  }
  return line;
}
vec3 shoulder( vec3 x ) { vec3 k = max( x - 0.72, vec3( 0.0 ) ); return min( x, vec3( 0.72 ) ) + 0.28 * ( 1.0 - exp( - k / 0.36 ) ); }
void main() {
  vec2 uv = gl_FragCoord.xy / vec2( textureSize( tSrc, 0 ) ), c = uv - 0.5;
  float r2 = dot( c * vec2( min( uAspect / 1.35, 1.35 ), 1.0 ), c * vec2( min( uAspect / 1.35, 1.35 ), 1.0 ) );
  vec2 ab = c * r2 * uAberration * 0.012;
  vec3 col = uAberration > 0.0 ? vec3( texture2D( tSrc, uv + ab ).r, texture2D( tSrc, uv ).g, texture2D( tSrc, uv - ab ).b ) : texture2D( tSrc, uv ).rgb;
  col += texture2D( tBloom, uv ).rgb * uBloom;
  col = shoulder( col * uExposure );
  vec3 s = toSrgb( clamp( col, 0.0, 1.0 ) );
  float l = dot( s, vec3( 0.299, 0.587, 0.114 ) );
  s = max( mix( vec3( l ), s, uSaturation ), 0.0 );
  s *= mix( uShadowTint, uLightTint, smoothstep( 0.1, 0.8, l ) );
  s = mix( s, s * s * ( 3.0 - 2.0 * s ), clamp( ( uContrast - 1.0 ) * 2.0, 0.0, 1.0 ) );
  float vig = 1.0 - uVignette * smoothstep( 0.10, 0.62, r2 );
  if ( uImpact.x > 0.0 ) {
    float e = smoothstep( uImpact.y - 0.015, uImpact.y + 0.015, l );
    s = mix( s, mix( uImpactDark, uImpactLight, uImpact.z > 0.5 ? 1.0 - e : e ), uImpact.x );
  } else s *= vig;
  if ( uRaysColor.a > 0.0 ) s = mix( s, uRaysColor.rgb, uRaysColor.a * raysAt( uv ) );
  s = mix( s, uFlash.rgb * mix( vig, 1.0, 0.35 ), uFlash.a );
  gl_FragColor = vec4( clamp( s * ( 1.0 - uBlack ), 0.0, 1.0 ), 1.0 );
}`;

/** 天空：渐变、方块月亮、像素星星、像素云。和几何一起画进多重采样的彩色图，轮廓边上才和天混得对 */
export const skyShader = /* glsl */ `
precision highp float;
uniform vec2 uTan; uniform vec2 uSize; uniform mat3 uToWorld; uniform vec3 uEye;
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform float uSpread; uniform float uStars;
uniform vec4 uMoon; uniform vec3 uMoonColor; uniform vec4 uClouds; uniform vec3 uCloudColor; uniform float uSec;
float h21( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  vec3 dir = normalize( uToWorld * vec3( ( gl_FragCoord.xy / uSize * 2.0 - 1.0 ) * uTan, - 1.0 ) );
  float h = dir.y;
  vec3 c = h >= 0.0 ? mix( uHorizon, uTop, 1.0 - exp( - h / uSpread ) ) : mix( uHorizon, uBottom, 1.0 - exp( h / 0.14 ) );
  if ( uStars > 0.0 && h > 0.02 ) {
    vec3 a = abs( dir );
    vec2 q = a.y > a.x && a.y > a.z ? dir.xz / a.y : a.x > a.z ? dir.yz / a.x + 3.0 : dir.xy / a.z + 7.0;
    vec2 cell = floor( q * 46.0 ), f = fract( q * 46.0 );
    float k = h21( cell );
    if ( k > 1.0 - 0.16 * uStars ) {
      vec2 at = vec2( h21( cell + 3.1 ), h21( cell + 5.7 ) ) * 0.8;
      float s = 0.05 + 0.08 * h21( cell + 9.3 );
      if ( f.x > at.x && f.y > at.y && f.x < at.x + s && f.y < at.y + s ) c += vec3( 0.75, 0.85, 1.0 ) * ( 0.35 + 0.65 * h21( cell + 1.7 ) ) * smoothstep( 0.02, 0.25, h );
    }
  }
  if ( uMoon.w > 0.0 ) {
    vec3 r = normalize( cross( vec3( 0.0, 1.0, 0.0 ), uMoon.xyz ) ), u = cross( uMoon.xyz, r );
    float f = dot( dir, uMoon.xyz );
    vec2 q = vec2( dot( dir, r ), dot( dir, u ) ) / max( f, 1e-3 );
    float e = max( abs( q.x ), abs( q.y ) );
    if ( f > 0.0 ) {
      vec2 cell = floor( ( q / uMoon.w + 0.5 ) * 8.0 );
      float shade = 0.86 + 0.14 * h21( cell + 2.0 );
      c = mix( c, uMoonColor * shade, 1.0 - smoothstep( uMoon.w * 0.5 - 0.0008, uMoon.w * 0.5 + 0.0008, e ) );
      c += uMoonColor * 0.16 * exp( - max( e - uMoon.w * 0.5, 0.0 ) / ( uMoon.w * 0.9 ) );
    }
  }
  if ( uClouds.x > 0.0 && h > 0.015 ) {
    vec2 q = uEye.xz + dir.xz / h * 110.0 + vec2( uSec * uClouds.y, 0.0 );
    vec2 cell = floor( q / 14.0 );
    float n = vnoise( cell * 0.17 ) * 0.7 + vnoise( cell * 0.45 + 9.0 ) * 0.3;
    float k = step( 1.0 - uClouds.x, n * 0.9 + 0.1 ) * smoothstep( 0.015, 0.09, h ) * 0.8;
    c = mix( c, uCloudColor, k );
  }
  gl_FragColor = vec4( c, 0.0 );
}`;
