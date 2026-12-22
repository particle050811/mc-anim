// 三渲二画布的全屏着色器（后期.ts 按顺序跑）。辅助图 tAux：x 纵深（0 = 天空），y 物体号 + 描边粗细 × 0.9，zw 视图空间法线。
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

/** 风雪在 d 米处积了多厚的雾；合成里画雾、描边随雾变淡共用 */
const hazeGlsl = 'float hazeTo( float d ) { float k = max( d - uStormFog.x, 0.0 ) / max( uStormFog.y, 1e-3 ); return uStormFog.z * ( 1.0 - exp( - 3.0 * pow( k, 1.25 ) ) ); }';

/**
 * 描边种子：近的一侧、挨着断崖的那一圈像素（纵深，物体号 + 粗细）。同一物体按自己的平面外推比，斜着的地面不会误判；
 * 同一物体上的台阶按落差大小给粗细，刚够得上的画细。一刀切的话，镜头退到落差卡线的距离，一条棱就断成一截一截、逐帧乱爬
 */
export const seedShader = /* glsl */ `${auxGlsl}
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy );
  vec4 c = auxAt( p );
  gl_FragColor = vec4( 0.0 );
  if ( c.x <= 0.0 || weightOf( c.y ) < 0.01 ) return;
  vec3 n = octDecode( c.zw );
  vec3 pos = rayAt( vec2( p ) + 0.5 ) * c.x;
  float plane = dot( n, pos );
  float g = groupOf( c.y ), edge = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    ivec2 o = i == 0 ? ivec2( 1, 0 ) : i == 1 ? ivec2( - 1, 0 ) : i == 2 ? ivec2( 0, 1 ) : ivec2( 0, - 1 );
    vec4 q = auxAt( p + o );
    if ( q.x <= 0.0 ) { edge = 1.0; continue; }
    if ( groupOf( q.y ) != g ) { if ( q.x > c.x ) edge = 1.0; continue; }
    float along = dot( n, rayAt( vec2( p + o ) + 0.5 ) );
    float expect = abs( along ) > 0.02 ? plane / along : q.x;
    if ( expect <= 0.0 || expect > c.x * 1.6 ) expect = c.x;
    edge = max( edge, smoothstep( 0.88, 1.18, ( q.x - expect ) / max( 0.22, c.x * 0.012 ) ) );
  }
  float w = weightOf( c.y ) * edge;
  if ( w >= 0.01 ) gl_FragColor = vec4( c.x, g + 0.9 * w, 0.0, 0.0 );
}`;

/** 种子往四周撑开（先横后竖），近的压远的；竖的那遍顺便和本点比远近，出描边（r 粗线，g 面与面交界的细线） */
export const spreadShader = /* glsl */ `${auxGlsl}
uniform sampler2D tSeed; uniform float uRadius; uniform bool uFinal; uniform float uCrease; uniform vec4 uStorm; uniform vec4 uStormFog;
${hazeGlsl}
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
  if ( best.x > 0.0 ) ink = c.x > 0.0 && g == groupOf( best.y ) ? smoothstep( 0.85, 1.15, ( z - best.x ) / max( 0.2, best.x * 0.01 ) ) : step( best.x * 1.0005, z );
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
  // 泡在雪雾里的东西线也跟着淡，不浮在雾上
  if ( uStorm.x > 0.0 ) { ink *= 1.0 - hazeTo( best.x ); line *= 1.0 - hazeTo( c.x ); }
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
uniform vec4 uStormFog; // 主体那么远以内不起雾（米）、再走多远雾满、最多盖多少、这一阵风的涌动
uniform vec4 uStormGust; // 风吹过几米（含涌动）、贴地雪沫的底高、高度、浓度
uniform vec4 uStormGrid; // 最近一层多远（米）、一层比一层远几倍、长焦推远几倍、花纹按镜头多高取；整镜不变，变了整层的花纹会跳
uniform vec4 uStormEye; // 风眼的轴（世界坐标）、底下最里一圈的半径
uniform vec4 uStormSpin; // 每升高一米半径加几米、多高、转过几米、浓度
uniform vec3 uStormColor; uniform vec3 uStormDeep; uniform vec3 uStormRight; uniform float uSec;
uniform int hdLampN; uniform vec4 hdLampPos[ ${maxLamps} ]; uniform vec4 hdLamp[ ${maxLamps} ]; uniform float uLampGlow[ ${maxLamps} ];
float h21( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
// 风雪：视线由近到远穿过九层，每层先积一段雪雾，再压一张被风撕开的雪幕、几道风线，再撒雪粒；近处的雪粒自然就大，远处的细到两个像素为止。
// 雪走固定在空中的弯道：同一条道里一样快，各道快慢不同，所以方向和疏密不死板，又是时间的函数，连着看不闪。
// 主体（uStormFog.x 米以内的像素）前面只留几片大的，背后照样浓，密度再大也认得出是谁
float torn( vec2 q ) {
  float big = vnoise( q * vec2( 0.085, 0.36 ) ) * 0.60 + vnoise( q * vec2( 0.24, 1.05 ) + 17.0 ) * 0.40;
  float thread = vnoise( q * vec2( 0.13, 4.6 ) + 5.0 ) * 0.55 + vnoise( q * vec2( 0.40, 12.0 ) + 9.0 ) * 0.45;
  return big + ( thread - 0.5 ) * 0.5;
}
// 一层雪粒：q 顺风、横风（米），cell 一格多大，half_ 半粗（米），px 一个像素多宽（米），slow 这一层放慢几成，longest 半长封顶（米）。返回盖住多少、多亮
vec2 grains( vec2 q, float layer, vec2 cell, float half_, float often, float px, float slow, float longest ) {
  float lane = floor( q.y / cell.y ), k = h21( vec2( lane, layer * 7.0 + 1.0 ) );
  float x = q.x - uStormGust.x * slow * ( 0.62 + 0.70 * k ) + k * cell.x * 37.0;
  vec2 id = vec2( floor( x / cell.x ), lane + layer * 131.0 );
  // 阵风一起雪粒变多：多出来的那些淡入淡出，不是一帧里蹦出来
  float a = h21( id ), ease = clamp( ( often * 1.08 - a ) / ( often * 0.16 + 1e-5 ), 0.0, 1.0 );
  if ( ease <= 0.0 ) return vec2( 0.0 );
  float b = h21( id + 17.3 ), c = h21( id + 31.7 );
  vec2 h = vec2( 1.0, half_ * ( 0.45 + 1.15 * b * b ) );
  h.y = max( h.y, px * 0.9 );
  h.x = min( h.y * ( 1.0 + uStorm.w * ( 0.3 + 3.2 * c * c ) ), min( cell.x * 0.42, max( longest, h.y ) ) );
  vec2 room = max( cell - 2.0 * h, vec2( 0.0 ) );
  vec2 at = h + room * vec2( h21( id + 5.9 ), fract( b * 7.31 ) );
  vec2 d = vec2( x - floor( x / cell.x ) * cell.x, q.y - lane * cell.y ) - at;
  vec2 on = clamp( ( h - abs( d ) ) / px + 0.5, 0.0, 1.0 );
  // 头亮尾淡
  return vec2( ease * on.x * on.y * mix( 0.4, 1.0, smoothstep( - h.x, h.x * 0.4, d.x ) ), 0.55 + 0.45 * fract( a * 291.7 ) );
}
// 风线：顺着弯道的短白道子，一根断成几截，中间粗两头尖，截与截之间粗细不同
float gale( vec2 q, float layer, vec2 cell, float often, float px, float slow ) {
  float lane = floor( q.y / cell.y ), k = h21( vec2( lane, layer * 11.0 + 5.0 ) );
  float x = q.x - uStormGust.x * slow * ( 1.05 + 0.5 * k ) + k * cell.x * 53.0;
  vec2 id = vec2( floor( x / cell.x ), lane + layer * 71.0 );
  float a = h21( id ), ease = clamp( ( often * 1.08 - a ) / ( often * 0.16 + 1e-5 ), 0.0, 1.0 );
  if ( ease <= 0.0 ) return 0.0;
  float b = h21( id + 23.1 ), long_ = cell.x * mix( 0.14, 0.44, b * b );
  float u = ( x - id.x * cell.x - cell.x * 0.5 ) / long_;
  float bits = vnoise( vec2( u * ( 2.0 + 3.0 * b ) + a * 300.0, 3.0 ) );
  float wide = cell.y * ( 0.02 + 0.07 * h21( id + 3.3 ) ) * max( 1.0 - u * u, 0.0 ) * smoothstep( 0.36, 0.72, bits ) * 1.5;
  float y = q.y - ( lane + 0.3 + 0.4 * fract( b * 9.7 ) ) * cell.y;
  return ease * clamp( ( wide - abs( y ) ) / px + 0.5, 0.0, 1.0 ) * smoothstep( px * 0.4, px * 1.4, wide ) * mix( 0.35, 1.0, smoothstep( - 1.0, 0.6, u ) );
}
${hazeGlsl}
// 风眼：绕竖轴的五层锥面，视线和每层进出各交一次；花纹沿着圈接得上，绕一圈往上爬
float ringHash( vec2 i, vec2 n ) { return h21( i - floor( i.x / n.x ) * n ); }
float ringNoise( vec2 p, vec2 n ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( ringHash( i, n ), ringHash( i + vec2( 1, 0 ), n ), f.x ), mix( ringHash( i + vec2( 0, 1 ), n ), ringHash( i + vec2( 1, 1 ), n ), f.x ), f.y ); }
void eddy( vec3 ray, float depth, float keep, inout vec3 col, inout float T ) {
  vec2 o = uEye.xz - uStormEye.xz;
  float y0 = uEye.y - uStormEye.y, rim = dot( ray.xz, ray.xz );
  for ( int i = 0; i < 10; i ++ ) {
    bool enter = i < 5;
    float fi = enter ? float( 4 - i ) : float( i - 5 ), wide = 1.0 + 0.36 * fi;
    float a = ( uStormEye.w + uStormSpin.x * y0 ) * wide, b = uStormSpin.x * ray.y * wide;
    float A = rim - b * b, B = dot( o, ray.xz ) - a * b, disc = B * B - A * ( dot( o, o ) - a * a );
    if ( disc <= 0.0 || abs( A ) < 1e-5 ) continue;
    float s = sqrt( disc ), t0 = ( - B - s ) / A, t1 = ( - B + s ) / A, t = enter ? min( t0, t1 ) : max( t0, t1 );
    float h = y0 + ray.y * t, R = a + b * t;
    if ( t <= 1.0 || t >= depth || h <= 0.0 || h >= uStormSpin.y || R <= 0.0 ) continue;
    float base = ( uStormEye.w + uStormSpin.x * uStormSpin.y * 0.35 ) * wide, turn = 6.2831853 * base;
    vec2 at = o + ray.xz * t;
    float u = atan( at.y, at.x ) / 6.2831853 + fi * 0.137 - uStormSpin.z / turn * ( 1.35 - 0.12 * fi );
    vec2 n0 = floor( vec2( turn / ( base * 0.62 ), 3.0 ) ), n1 = floor( vec2( turn / ( base * 0.30 ), 7.0 ) ), n2 = floor( vec2( turn / ( base * 0.42 ), 26.0 ) );
    float y = h / ( base * 0.42 );
    float m = ringNoise( vec2( u * n0.x, y * 1.0 + u * n0.y ) + fi * 13.0, n0 ) * 0.6 + ringNoise( vec2( u * n1.x, y * 2.4 + u * n1.y ) + fi * 29.0, n1 ) * 0.4;
    m += ( ringNoise( vec2( u * n2.x, y * 9.0 + u * n2.y ) + fi * 7.0, n2 ) - 0.5 ) * 0.42;
    float top = smoothstep( uStormSpin.y, uStormSpin.y * 0.7, h ) * smoothstep( 0.0, uStormSpin.y * 0.04, h );
    float sheet = smoothstep( 0.44, 0.66, m ), white = smoothstep( 0.56, 0.74, m );
    float k = clamp( uStormSpin.w * ( 1.0 + 0.4 * uStormFog.w ) * ( 0.10 + 0.55 * sheet ) * top * ( enter ? mix( 0.12, 1.0, keep ) : 1.0 ), 0.0, 0.92 );
    col += T * k * mix( uStormDeep * 2.2, uStormColor, 0.22 + 0.78 * white );
    T *= 1.0 - k;
  }
}
vec4 stormAt( vec3 ray, float depth ) {
  vec3 col = vec3( 0.0 ); float T = 1.0;
  float speed = max( length( uStorm.yz ), 1e-3 ), blown = uStormGust.x, clear = uStormFog.x;
  vec2 wind = vec2( uStorm.y, - uStorm.z ) / speed, look = vec2( dot( ray, uStormRight ), ray.y );
  float keep = clear > 0.0 ? smoothstep( clear, clear * 1.3, depth ) : 1.0;
  float thick = uStorm.x * ( 1.0 + 0.55 * uStormFog.w );
  float near = uStormGrid.x, ratio = uStormGrid.y, zoom = uStormGrid.z, pixel = uTan.y * 2.0 / float( textureSize( tAux, 0 ).y );
  // 雾被照得多亮：越密越白，越往天上越暗
  float pale = 0.34 + 0.40 * smoothstep( 0.9, 1.5, uStorm.x ), lift = 1.0 - 0.55 * smoothstep( 0.0, 0.75, ray.y );
  // 雪粒永远比雪雾白，落在白雪身上也不成暗点
  vec3 blue = uStormColor * vec3( 0.42, 0.74, 1.20 ), white = mix( uStormColor, vec3( max( uStormColor.b, 0.62 ) ), 0.62 ) * vec3( 0.94, 1.0, 1.06 );
  bool eyeLeft = uStormSpin.w > 0.0;
  float eyeAt = length( uEye.xz - uStormEye.xz ) - uStormEye.w * 2.0, hazed = 0.0;
  for ( int i = 0; i < 9; i ++ ) {
    float fi = float( i ), d = near * pow( ratio, fi );
    if ( eyeLeft && d > eyeAt ) { eddy( ray, depth, keep, col, T ); eyeLeft = false; }
    if ( d * 0.92 > depth ) break;
    float seen = smoothstep( d * 0.92, d * 1.08, depth );
    float bend = 0.34 * ( h21( vec2( fi, 3.0 ) ) - 0.5 );
    vec2 ax = normalize( wind + vec2( - wind.y, wind.x ) * bend );
    vec2 p = vec2( look.x * d, uStormGrid.w + look.y * d ), q = vec2( dot( p, ax ), dot( p, vec2( - ax.y, ax.x ) ) );
    float s = 1.0 + d * 0.20;
    q.y += s * ( 0.50 * sin( q.x / ( s * 2.7 ) + fi * 2.1 + uSec * 0.6 ) + 0.17 * sin( q.x / ( s * 1.1 ) + q.y / ( s * 1.9 ) + fi * 4.7 - uSec * 0.9 ) );
    vec2 g = vec2( q.x - blown * ( 0.85 + 0.25 * h21( vec2( fi, 9.0 ) ) ), q.y ) / s + fi * vec2( 37.0, 19.0 );
    float m = torn( g );
    // 雪雾：缝里是深蓝，被照到的才泛白
    float fog = hazeTo( min( d, depth ) ), add = clamp( ( fog - hazed ) / max( 1.0 - hazed, 1e-3 ) * ( 0.75 + 0.6 * m ), 0.0, 1.0 );
    hazed = max( fog, hazed );
    vec3 tone = mix( uStormDeep, blue * pale, smoothstep( 0.34, 0.74, m ) * lift );
    col += T * add * tone;
    T *= 1.0 - add;
    // 雪幕：两档明暗，边上是一缕缕的
    float ground = uStormGust.w > 0.0 ? uStormGust.w * exp( - max( uEye.y + look.y * d - uStormGust.y, 0.0 ) / uStormGust.z ) : 0.0;
    float sheet = 0.42 * smoothstep( 0.50, 0.57, m ) + 0.58 * smoothstep( 0.60, 0.68, m );
    float a = clamp( ( thick * 0.52 * sheet + ground * ( 0.12 + 0.6 * sheet ) ) * mix( 0.30, 1.0, smoothstep( 0.0, 3.0, fi ) ) * mix( 0.10, 1.0, keep ) * seen, 0.0, 0.92 );
    col += T * a * mix( blue * 0.50, mix( uStormColor, white, 0.35 ) * 0.78, smoothstep( 0.57, 0.72, m ) ) * lift;
    T *= 1.0 - a;
    // 贴镜头的三层照实速度走，一帧能跨掉画宽的四分之一，看着是一闪一闪的白片：放慢到一帧 2%～5%。只能按层号给定数，跟着焦距变的话整层会跳
    float slow = i == 0 ? 0.34 : i == 1 ? 0.50 : i == 2 ? 0.74 : 1.0, longest = 0.058 * d * uTan.x;
    // 风线
    float l = i < 7 ? gale( q + 13.0, fi, s * vec2( 6.0, 0.42 ), 0.15 * min( thick, 1.4 ), d * pixel * ( i < 2 ? 2.0 : 1.0 ), slow ) * 0.66 * keep * seen : 0.0;
    col += T * l * white * 1.1;
    T *= 1.0 - l;
    // 雪粒：主的一层，再错开撒一层更细的。远的暗下去，不在远山上撒盐
    float grow = max( 1.0, d / ( 22.0 * zoom ) ), few = min( thick, 1.4 ), front = i < 3 ? mix( 0.40, 1.0, keep ) : mix( 0.05, 1.0, keep );
    vec2 one = grains( q, fi, vec2( 0.50, 0.17 ) * grow, 0.026 * grow, ( i < 2 ? 0.09 : 0.40 ) * few * front, d * pixel * ( i == 0 ? 3.0 : 1.0 ), slow, longest );
    vec2 two = grains( q + 71.0, fi + 40.0, vec2( 0.20, 0.078 ) * grow, 0.012 * grow, ( i < 2 ? 0.04 : 0.46 ) * few * front, d * pixel, slow, longest );
    float f = max( one.x, two.x * 0.75 ) * seen * 0.92;
    col += T * f * white * mix( 1.75, 0.80, clamp( fi / 7.0, 0.0, 1.0 ) ) * ( one.x > two.x ? one.y : two.y );
    T *= 1.0 - f;
  }
  if ( eyeLeft ) eddy( ray, depth, keep, col, T );
  float rest = clamp( ( hazeTo( depth ) - hazed ) / max( 1.0 - hazed, 1e-3 ), 0.0, 1.0 );
  col += T * rest * mix( uStormDeep, blue * pale, 0.4 * lift );
  T *= 1.0 - rest;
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

/** 出片：泛光 → 曝光 → 软切顶（各通道分开切，橙色过曝先变黄再变白，同参考片）→ 反差、饱和、偏色、暗角 → 速度线、亮光 → 切镜时挡在镜头前的东西 → 压黑 */
export const gradeShader = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform sampler2D tBloom;
uniform vec3 uBloom; uniform float uExposure; uniform float uContrast; uniform float uSaturation;
uniform vec3 uShadowTint; uniform vec3 uLightTint; uniform float uVignette; uniform float uAberration; uniform float uBlack;
uniform vec4 uRays; uniform vec4 uRaysColor; // 汇聚点 xy、里圈半径、种子；颜色、量
uniform vec4 uFlash; uniform vec3 uFlashAt; uniform float uAspect; // uFlashAt：光的中心 xy、照多远（0 = 整屏）
uniform vec4 uWhip; // 甩镜：挪多少 xy、糊多长 xy
// 转场（布光.ts 的 wipe）：哪种、前沿、后沿、种子；方向 xy、格子、边多碎；边糊多宽；三档色
uniform vec4 uWipe; uniform vec4 uWipeWay; uniform float uWipeEdge; uniform vec3 uWipeTone[ 3 ];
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
float wh( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 + uWipe.w * 0.0713 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float wn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( wh( i ), wh( i + vec2( 1, 0 ) ), f.x ), mix( wh( i + vec2( 0, 1 ) ), wh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec3 tone( float t ) { return t < 0.5 ? mix( uWipeTone[ 0 ], uWipeTone[ 1 ], max( t, 0.0 ) * 2.0 ) : mix( uWipeTone[ 1 ], uWipeTone[ 2 ], min( t, 1.0 ) * 2.0 - 1.0 ); }
// 一面高低不平的方块：比上面那格高就露一道亮的顶边，比旁边矮就落一道影子，高低不同的地方描线
float rise( vec2 id ) { return floor( wn( id * 0.19 ) * 5.0 + wh( id + 5.0 ) * 1.6 ); }
vec3 relief( vec2 id, vec2 f ) {
  float h = rise( id ), up = rise( id + vec2( 0, 1 ) ), low = rise( id - vec2( 0, 1 ) ), left = rise( id - vec2( 1, 0 ) ), right = rise( id + vec2( 1, 0 ) );
  float t = 0.1 + 0.135 * h;
  if ( up < h && f.y > 0.74 ) t += 0.34;
  if ( up > h && f.y > 0.62 ) t -= 0.26;
  if ( left > h && f.x < 0.3 ) t -= 0.22;
  float line = min( min( up == h ? 1.0 : 1.0 - f.y, low == h ? 1.0 : f.y ), min( left == h ? 1.0 : f.x, right == h ? 1.0 : 1.0 - f.x ) );
  vec3 c = tone( clamp( t, 0.0, 1.0 ) );
  return mix( c * 0.5, c, smoothstep( 0.03, 0.075, line ) );
}
// 风卷着的雪：一缕缕雪雾，外加三层顺风拉长的雪粒。run 是风吹过多远，n 带回雾的浓淡
vec3 gale( vec2 p, vec2 wind, float run, out float n ) {
  vec2 q = vec2( dot( p, wind ), dot( p, vec2( - wind.y, wind.x ) ) );
  n = wn( vec2( q.x * 1.5 - run * 2.0, q.y * 4.5 + 3.0 ) ) * 0.6 + wn( vec2( q.x * 3.5 - run * 6.0, q.y * 13.0 ) ) * 0.4;
  vec3 c = tone( 0.08 + 0.72 * n );
  for ( int i = 0; i < 3; i ++ ) {
    float s = 0.013 + 0.011 * float( i * i ), far = float( i );
    vec2 g = vec2( q.x - run * ( 3.0 + 2.2 * far ), q.y ) / vec2( s * 5.0, s * 2.2 ), id = floor( g ), f = fract( g );
    float k = wh( id + far * 17.0 );
    vec2 off = abs( f - 0.5 - 0.22 * ( vec2( wh( id + 31.0 ), wh( id + 47.0 ) ) - 0.5 ) );
    if ( k > 0.5 && off.x < 0.14 + 0.24 * wh( id + 61.0 ) && off.y < 0.2 ) c = mix( c, uWipeTone[ 2 ], 0.5 + 0.22 * far );
  }
  return c;
}
// 挡在镜头前的东西：颜色、盖住多少
vec4 wipeAt( vec2 uv ) {
  vec2 p = ( uv - 0.5 ) * vec2( uAspect, 1.0 );
  int kind = int( uWipe.x + 0.5 );
  float grid = uWipeWay.z, rag = uWipeWay.w, soft = uWipeEdge, mid = 0.5 * ( uWipe.y + uWipe.z ), n;
  if ( kind == 4 ) {
    vec3 c = gale( p, uWipeWay.xy, mid, n );
    float along = dot( p, uWipeWay.xy ), chip = rag * n;
    return vec4( c, smoothstep( 0.0, soft, uWipe.y - chip - along ) * smoothstep( 0.0, soft, along - uWipe.z - chip ) );
  }
  if ( kind == 5 ) {
    vec3 c = gale( p, uWipeWay.xy, uWipe.z, n );
    return vec4( c, smoothstep( 0.0, 1.0, uWipe.y * 1.8 - 0.8 * n ) );
  }
  if ( kind == 6 ) {
    vec2 q = grid > 0.0 ? ( floor( p / grid ) + 0.5 ) * grid : p;
    float y = q.y - uWipeWay.x, x = 2.0 * q.x / uAspect, gap = uWipe.y * ( 1.0 - uWipe.z * x * x ), at = fract( q.x / uWipeWay.y );
    // 上排的牙往下、下排往上，错开半颗，合死正好咬满
    float saw = rag * ( 0.5 - abs( 2.0 * at - 1.0 ) ), upper = y - gap + saw, lower = - y - gap - saw, deep = max( upper, lower );
    if ( rag <= 0.0 ) return vec4( uWipeTone[ 0 ], smoothstep( 0.0, soft, deep ) );
    bool top = upper > lower;
    // 离牙根多远，正的是牙床
    float root = ( top ? y : - y ) - gap - rag * 0.5, side = top ? at : fract( at + 0.5 );
    if ( root > 0.0 ) { vec2 g = p / ( grid * 3.0 ); return vec4( root < grid * 1.1 ? uWipeTone[ 0 ] : mix( uWipeTone[ 0 ], relief( floor( g ), fract( g ) ), 0.8 ), step( 0.0, deep ) ); }
    // 一颗牙：左边受光、右边背光，牙根沾着肉色，轮廓描线
    vec3 c = vec3( 0.93, 0.84, 0.77 ) * ( side < 0.36 ? 1.0 : side < 0.62 ? 0.84 : 0.6 );
    c = mix( c, uWipeTone[ 2 ] * 0.8, 0.6 * smoothstep( - 0.35, 0.0, root / rag ) );
    return vec4( deep < grid * 1.2 ? uWipeTone[ 0 ] : c, step( 0.0, deep ) );
  }
  bool slab = kind == 1, round_ = kind == 3;
  // 格子跟着这团东西一起走；炸开的那种越往外越大
  float grow = 1.0 + 1.5 * max( uWipe.z, 0.0 );
  vec2 q = round_ ? p / grow : vec2( dot( p, uWipeWay.xy ) - mid, dot( p, vec2( - uWipeWay.y, uWipeWay.x ) ) );
  vec2 id = floor( q / grid ), at = ( id + 0.5 ) * grid;
  float along = round_ ? length( at ) * grow : slab ? q.x + mid : at.x + mid;
  float chip = slab ? wh( vec2( 0.5, id.y ) ) : wn( id * 0.23 ) * 0.75 + wh( id ) * 0.25;
  float ahead = uWipe.y - rag * chip - along, behind = along - uWipe.z - rag * ( slab ? wh( vec2( 7.5, id.y ) ) : 1.0 - chip );
  float cover = smoothstep( 0.0, soft, ahead ) * smoothstep( 0.0, soft, behind );
  // 整根的：竖着一道道纹，后面那条边受光
  if ( slab ) return vec4( tone( 0.12 + 0.5 * wn( vec2( q.x * 10.0, id.y * 0.35 ) ) + 0.6 * exp( - max( behind, 0.0 ) / 0.13 ) ), cover );
  // 团外面甩出来的大块：顶上亮、侧面暗一档，描边
  float size = grid * 2.2;
  vec2 big = floor( q / size ), f = fract( q / size ) - 0.5;
  float far = round_ ? length( big + 0.5 ) * size * grow : ( big.x + 0.5 ) * size + mid;
  float loose = max( max( far - uWipe.y, uWipe.z - far ) + rag * 0.4, 0.0 ), r = 0.16 + 0.26 * wh( big + 3.1 ), e = max( abs( f.x ), abs( f.y ) );
  if ( e < r && wh( big + 9.7 ) < 0.5 * exp( - loose / 0.22 ) ) return vec4( ( f.y > r * 0.35 ? uWipeTone[ 2 ] : uWipeTone[ 1 ] ) * ( e > r - 0.045 ? 0.5 : 1.0 ), 1.0 );
  return vec4( relief( id, fract( q / grid ) ), cover );
}
// 甩镜时画面顺着糊开，出了边就照镜子接着取
vec2 fold( vec2 v ) { return 1.0 - abs( 1.0 - mod( v, 2.0 ) ); }
vec3 smeared( vec2 uv ) {
  vec3 sum = vec3( 0.0 );
  float jitter = wh( gl_FragCoord.xy );
  for ( int i = 0; i < 40; i ++ ) sum += min( texture2D( tSrc, fold( uv + uWhip.xy + uWhip.zw * ( ( float( i ) + jitter ) / 40.0 - 0.5 ) ) ).rgb, vec3( 6.0 ) );
  return sum / 40.0;
}
vec3 shoulder( vec3 x ) { vec3 k = max( x - 0.72, vec3( 0.0 ) ); return min( x, vec3( 0.72 ) ) + 0.28 * ( 1.0 - exp( - k / 0.36 ) ); }
void main() {
  vec2 uv = gl_FragCoord.xy / vec2( textureSize( tSrc, 0 ) ), c = uv - 0.5;
  float r2 = dot( c * vec2( min( uAspect / 1.35, 1.35 ), 1.0 ), c * vec2( min( uAspect / 1.35, 1.35 ), 1.0 ) );
  vec2 ab = c * r2 * uAberration * 0.012;
  bool whipped = uWhip != vec4( 0.0 );
  vec3 col = whipped ? smeared( uv ) : uAberration > 0.0 ? vec3( texture2D( tSrc, uv + ab ).r, texture2D( tSrc, uv ).g, texture2D( tSrc, uv - ab ).b ) : texture2D( tSrc, uv ).rgb;
  col += texture2D( tBloom, whipped ? fold( uv + uWhip.xy ) : uv ).rgb * uBloom;
  col = shoulder( col * uExposure );
  vec3 s = toSrgb( clamp( col, 0.0, 1.0 ) );
  float l = dot( s, vec3( 0.299, 0.587, 0.114 ) );
  s = max( mix( vec3( l ), s, uSaturation ), 0.0 );
  s *= mix( uShadowTint, uLightTint, smoothstep( 0.1, 0.8, l ) );
  s = mix( s, s * s * ( 3.0 - 2.0 * s ), clamp( ( uContrast - 1.0 ) * 2.0, 0.0, 1.0 ) );
  float vig = 1.0 - uVignette * smoothstep( 0.10, 0.62, r2 );
  s *= vig;
  if ( uRaysColor.a > 0.0 ) s = mix( s, uRaysColor.rgb, uRaysColor.a * raysAt( uv ) );
  if ( uFlash.a > 0.0 ) {
    // 有光源的从那一点往外散，叠上去；整屏的蒙一层，边上带点暗角
    vec2 d = ( uv - uFlashAt.xy ) * vec2( uAspect, 1.0 ) / max( uFlashAt.z, 1e-3 );
    s = uFlashAt.z > 0.0 ? 1.0 - ( 1.0 - clamp( s, 0.0, 1.0 ) ) * ( 1.0 - uFlash.rgb * uFlash.a * exp( - dot( d, d ) ) ) : mix( s, uFlash.rgb * mix( vig, 1.0, 0.35 ), uFlash.a );
  }
  if ( uWipe.x > 0.0 ) { vec4 w = wipeAt( uv ); s = mix( s, w.rgb * mix( vig, 1.0, 0.45 ), w.a ); }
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
