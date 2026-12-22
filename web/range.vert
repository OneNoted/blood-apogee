#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 paint;
uniform mat4 eye;
uniform float time;
uniform mat4 model;
uniform vec4 lens;
out vec3 where;
out vec3 base;
out float detail;
flat out int surface;
void main(){
    where=(model*vec4(position,1.)).xyz;
    if(int(paint.y)==7)where.x+=320.*sin(time*.023+paint.z);
    if(int(paint.y)==8)where.z+=sin(time*2.7+position.x*.76)*.18;
    vec3 p=transpose(mat3(eye))*(where-eye[3].xyz);
    float z=-p.z;
    gl_Position=vec4(p.xy/lens.xy,((lens.w+lens.z)*z-2.*lens.w*lens.z)/(lens.w-lens.z),z);
    uint rgb=uint(paint.x);
    base=vec3(float((rgb>>16u)&255u),float((rgb>>8u)&255u),float(rgb&255u))/255.;
    surface=int(paint.y);
    detail=paint.z;
}
