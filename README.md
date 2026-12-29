# usage-meter

Claude 입력창 위에 사용량을 Pretendard 글꼴로 항상 표시하는 플러그인(mod)입니다.

- 5시간 사용량과 초기화까지 남은 시간
- 주간 사용량과 초기화까지 남은 시간
- 현재 대화의 컨텍스트 사용량

70% 이상은 주황색, 90% 이상은 빨간색으로 표시됩니다.

## 설치

데스크톱 앱: 입력창 옆 `+` → Plugins → Add marketplace 에 `Proxy-James/Claude-Usage` 입력 → Add plugin

터미널:

```
/plugin install usage-meter --marketplace Proxy-James/Claude-Usage
```

## 명령어

`/usage-meter` : 표시 위치를 입력창 위와 오른쪽 사이에서 바꿉니다. 오른쪽에서는 앱 기본 글꼴로 표시되며, 창이 좁으면 보이지 않을 수 있습니다.

## 참고

- 사용량은 Claude의 응답을 한 번 받은 뒤부터 표시됩니다. 값이 없으면 `–` 로 표시됩니다.
- 컨텍스트는 대화를 압축하거나 초기화한 직후에는 `–` 로 표시됩니다.

## 글꼴

필요한 글자만 추린 [Pretendard](https://github.com/orioncactus/pretendard) 를 `hooks/font.ts` 에 담았습니다. 라이선스는 `LICENSE-Pretendard.txt` (SIL OFL 1.1) 를 따릅니다.
