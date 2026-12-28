// Standalone SDK host. Exercises the built DLL without starting a game.
#include <winsock2.h>
#include <windows.h>
#include <cassert>
#include "scssdk_telemetry.h"
#include "eurotrucks2/scssdk_eut2.h"
static scs_telemetry_event_callback_t events[10]{};
static scs_telemetry_channel_callback_t left;
static scs_context_t dest;
static SCSAPI_VOID logMessage(scs_log_type_t,scs_string_t){}
static SCSAPI_RESULT onEvent(scs_event_t id,scs_telemetry_event_callback_t cb,scs_context_t){
  events[id]=cb;return SCS_RESULT_ok;
}
static SCSAPI_RESULT onChannel(scs_string_t name,scs_u32_t,scs_value_type_t,scs_u32_t,scs_telemetry_channel_callback_t cb,scs_context_t ctx){
  if(!strcmp(name,"truck.light.lblinker")){left=cb;dest=ctx;}
  return SCS_RESULT_ok;
}
int main(){
  WSADATA data{};
  assert(!WSAStartup(MAKEWORD(2,2),&data));
  SOCKET listener=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);
  sockaddr_in target{};
  target.sin_family=AF_INET;
  target.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
  target.sin_port=htons(38475);
  assert(!bind(listener,(sockaddr*)&target,sizeof(target)));
  DWORD timeout=1500;
  setsockopt(listener,SOL_SOCKET,SO_RCVTIMEO,(char*)&timeout,sizeof(timeout));
  HMODULE plugin=LoadLibraryW(L"release\\truck\\SwordryTruckSync.dll");
  assert(plugin);
  auto init=(decltype(&scs_telemetry_init))GetProcAddress(plugin,"scs_telemetry_init");
  auto shutdownPlugin=(decltype(&scs_telemetry_shutdown))GetProcAddress(plugin,"scs_telemetry_shutdown");
  assert(init&&shutdownPlugin);
  scs_telemetry_init_params_v101_t args{};
  args.common.game_id=SCS_GAME_ID_EUT2;
  args.common.log=logMessage;
  args.register_for_event=onEvent;
  args.register_for_channel=onChannel;
  assert(init(SCS_TELEMETRY_VERSION_1_01,&args)==SCS_RESULT_ok);
  assert(left&&dest);
  scs_value_t v{};
  v.type=SCS_VALUE_TYPE_bool;
  v.value_bool.value=1;
  left("truck.light.lblinker",SCS_U32_NIL,&v,dest);
  events[4](4,nullptr,nullptr);
  events[2](2,nullptr,nullptr);
  struct {char tag[4];float value[37];} frame{};
  auto receive=[&](float pause){
    assert(recv(listener,(char*)&frame,sizeof(frame),0)==sizeof(frame));
    assert(!memcmp(frame.tag,"ST1E",4));
    assert(frame.value[0]==1&&frame.value[1]==0&&frame.value[34]==pause);
  };
  receive(0);
  events[3](3,nullptr,nullptr);
  receive(1);
  shutdownPlugin();
  receive(-1);
  FreeLibrary(plugin);
  closesocket(listener);
  WSACleanup();
}
