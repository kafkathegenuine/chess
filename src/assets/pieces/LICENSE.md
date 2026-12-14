# 3D 기물 모양 출처

`pieces.bin`과 `pieces.json`은 아래 모델에서 폰·나이트·비숍·룩의 위치·법선·인덱스만 뽑아
크기와 기준점을 바꾸고 양자화한 것이다(`scripts/build-pieces.js`). 재질·질감은 쓰지 않는다.

- 모델: "A Beautiful Game" — Khronos Group glTF-Sample-Assets
  <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ABeautifulGame>
- 원작: Moeen Sayed, Mujtaba Sayed (SideFX Karma 튜토리얼용). Academy Software Foundation이 재배포.
- GLB 변환: Chris Rydalch, Jonathan Stone. glTF 변환: Ed Mackey.
- 원본 저작권 표기:
  - © 2020, ASWF. Creative Commons Attribution 4.0 International — MaterialX Project for Original model
  - © 2022, Ed Mackey. Creative Commons Attribution 4.0 International
- 라이선스: CC BY 4.0 <https://creativecommons.org/licenses/by/4.0/legalcode>
- 바꾼 점: 네 기물만 추출, 받침 바닥 가운데를 원점으로 이동, 크기 조정(나이트 키 1.8, 폰 1.35배 추가), Int16/Int8 양자화.
