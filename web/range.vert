#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 paint;
uniform mat4 eye;
uniform float time;
uniform mat4 model;
uniform vec4 socks[6];
uniform vec4 lens;
out vec3 where;
out vec3 base;
out float detail;
flat out int surface;
void main(){
    where=(model*vec4(position,1.)).xyz;
    if(int(paint.y)==CLOUD)where.x+=320.*sin(time*.023+paint.z);
    if(int(paint.y)==SOCK){
        vec4 sock=socks[int(paint.z)];
        vec2 local=position.xz-sock.xy;
        local.y+=sin(time*3.4+local.x*.76)*.41*smoothstep(.7,8.,local.x);
        where.xz=sock.xy+mat2(sock.zw,-sock.w,sock.z)*local;
    }
    vec3 p=transpose(mat3(eye))*(where-eye[3].xyz);
    float z=-p.z;
    gl_Position=vec4(p.xy/lens.xy,((lens.w+lens.z)*z-2.*lens.w*lens.z)/(lens.w-lens.z),z);
    uint rgb=uint(paint.x);
    base=vec3(float((rgb>>16u)&255u),float((rgb>>8u)&255u),float(rgb&255u))/255.;
    surface=int(paint.y);
    detail=paint.z;
}
