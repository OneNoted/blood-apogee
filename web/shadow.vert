#version 300 es
layout(location=0) in vec3 position;
void main(){
    gl_Position=vec4((position.xz-position.y*vec2(.64,-.32)/.81)/2930.,-position.y/1100.,1.);
}
