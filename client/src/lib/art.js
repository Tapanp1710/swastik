/* =========================================================
   Procedural SVG food illustrations (used until real photos are added)
   ========================================================= */

  function rng(seed) {
    var s = 0;
    for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  var f = function (n) { return Math.round(n * 10) / 10; };

  function defs(id) {
    return (
      '<defs>' +
      '<radialGradient id="plate-' + id + '" cx="50%" cy="40%" r="60%">' +
      '<stop offset="0" stop-color="#fff"/><stop offset=".75" stop-color="#FFF4D6"/><stop offset="1" stop-color="#F7D58B"/></radialGradient>' +
      '<radialGradient id="ball-' + id + '" cx="35%" cy="30%" r="70%">' +
      '<stop offset="0" stop-color="#FFE08A"/><stop offset=".55" stop-color="#F7A21B"/><stop offset="1" stop-color="#C2560A"/></radialGradient>' +
      '<radialGradient id="dark-' + id + '" cx="35%" cy="30%" r="70%">' +
      '<stop offset="0" stop-color="#C98B4A"/><stop offset=".6" stop-color="#8A4B1C"/><stop offset="1" stop-color="#5A2C0C"/></radialGradient>' +
      '<radialGradient id="pale-' + id + '" cx="35%" cy="30%" r="75%">' +
      '<stop offset="0" stop-color="#FFF6DA"/><stop offset=".6" stop-color="#F6D38A"/><stop offset="1" stop-color="#D99A3E"/></radialGradient>' +
      '<radialGradient id="green-' + id + '" cx="40%" cy="30%" r="70%">' +
      '<stop offset="0" stop-color="#A3B95A"/><stop offset=".6" stop-color="#6B7F2A"/><stop offset="1" stop-color="#46561A"/></radialGradient>' +
      '<radialGradient id="podi-' + id + '" cx="40%" cy="30%" r="70%">' +
      '<stop offset="0" stop-color="#C89A5A"/><stop offset=".6" stop-color="#8E5B26"/><stop offset="1" stop-color="#5E3812"/></radialGradient>' +
      '<filter id="sh-' + id + '" x="-20%" y="-20%" width="140%" height="140%">' +
      '<feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#7A3A06" flood-opacity=".28"/></filter>' +
      '</defs>'
    );
  }

  function plate(id) {
    return (
      '<ellipse cx="100" cy="122" rx="86" ry="58" fill="#E9A93A" opacity=".25"/>' +
      '<ellipse cx="100" cy="116" rx="84" ry="56" fill="url(#plate-' + id + ')" stroke="#F2B544" stroke-width="2"/>' +
      '<ellipse cx="100" cy="114" rx="64" ry="40" fill="none" stroke="#F6C86A" stroke-width="1.5" opacity=".7"/>'
    );
  }

  function spiralPath(cx, cy, turns, gap) {
    var d = "", steps = turns * 40;
    for (var i = 0; i <= steps; i++) {
      var t = (i / 40) * Math.PI * 2;
      var r = 3 + gap * (t / (Math.PI * 2));
      var x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r * 0.62;
      d += (i ? "L" : "M") + f(x) + " " + f(y);
    }
    return d;
  }

  function leaf(x, y, s, rot, c) {
    return '<path transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(rot) + ') scale(' + s + ')" ' +
      'd="M0 0 C6 -10 20 -10 28 0 C20 10 6 10 0 0Z" fill="' + c + '"/>' +
      '<path transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(rot) + ') scale(' + s + ')" d="M2 0 L26 0" stroke="#2F3D0E" stroke-width=".8" opacity=".5"/>';
  }

  function chilli(x, y, rot) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ')">' +
      '<path d="M0 0 C10 -4 26 -2 36 8 C24 4 10 6 0 6Z" fill="#D7261E"/>' +
      '<path d="M0 0 C-4 -2 -6 -6 -4 -9" stroke="#3F7D20" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>';
  }

  var painters = {
    spiral: function (id, r) {
      var s = "", pos = [[72, 100], [128, 98], [100, 128]];
      pos.forEach(function (p) {
        s += '<path d="' + spiralPath(p[0], p[1], 3, 7.5) + '" fill="none" stroke="#B5651D" stroke-width="7.5" stroke-linecap="round" filter="url(#sh-' + id + ')"/>';
        s += '<path d="' + spiralPath(p[0], p[1], 3, 7.5) + '" fill="none" stroke="#F0B75A" stroke-width="4" stroke-linecap="round"/>';
        for (var i = 0; i < 14; i++) {
          var a = r() * Math.PI * 2, d = 4 + r() * 20;
          s += '<circle cx="' + f(p[0] + Math.cos(a) * d) + '" cy="' + f(p[1] + Math.sin(a) * d * 0.6) + '" r="1" fill="#3B1E08" opacity=".6"/>';
        }
      });
      return s;
    },
    ring: function (id) {
      var s = "", pos = [[70, 112, 1], [130, 112, 1], [100, 92, 1.05]];
      pos.forEach(function (p) {
        s += '<g filter="url(#sh-' + id + ')"><ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + 30 * p[2] + '" ry="' + 20 * p[2] + '" fill="url(#ball-' + id + ')"/>' +
          '<ellipse cx="' + p[0] + '" cy="' + (p[1] - 1) + '" rx="' + 9 * p[2] + '" ry="' + 5.5 * p[2] + '" fill="#F7E3B0" stroke="#A9520E" stroke-width="2"/></g>';
        s += '<path d="M' + (p[0] - 18) + ' ' + (p[1] - 10) + ' q 6 -4 12 -1" stroke="#fff" stroke-width="2" opacity=".55" fill="none" stroke-linecap="round"/>';
      });
      s += leaf(138, 78, 0.7, -30, "#3F7D20") + leaf(52, 82, 0.6, 200, "#4E8F28");
      return s;
    },
    dots: function (id, r) {
      var s = "";
      for (var i = 0; i < 150; i++) {
        var a = r() * Math.PI * 2, d = Math.sqrt(r()) * 56;
        var x = 100 + Math.cos(a) * d, y = 112 + Math.sin(a) * d * 0.55 - (56 - d) * 0.35;
        var c = r() < 0.15 ? "#D9480F" : r() < 0.5 ? "#F59F00" : "#F7B32B";
        s += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(3 + r() * 2.2) + '" fill="' + c + '" stroke="#B85A0B" stroke-width=".6"/>';
      }
      for (var j = 0; j < 9; j++) {
        var a2 = r() * Math.PI * 2, d2 = Math.sqrt(r()) * 44;
        s += '<ellipse cx="' + f(100 + Math.cos(a2) * d2) + '" cy="' + f(108 + Math.sin(a2) * d2 * 0.5) + '" rx="5" ry="3.6" fill="#E9C48A" stroke="#9A6224" stroke-width=".8"/>';
      }
      s += leaf(60, 92, 0.6, -20, "#3F7D20") + leaf(136, 96, 0.55, 160, "#4E8F28") + chilli(112, 80, 18);
      return s;
    },
    loops: function (id) {
      var s = "", pos = [[74, 104], [128, 104], [101, 126]];
      pos.forEach(function (p) {
        s += '<g filter="url(#sh-' + id + ')">';
        for (var k = 4; k >= 1; k--) {
          s += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + (k * 6.2) + '" ry="' + (k * 4) + '" fill="none" stroke="#A6561A" stroke-width="5.5"/>' +
            '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + (k * 6.2) + '" ry="' + (k * 4) + '" fill="none" stroke="#E5A04C" stroke-width="2.6"/>';
        }
        s += '</g>';
      });
      return s;
    },
    ball: function (id, r) {
      var s = "", pos = [[74, 116, 24], [126, 116, 24], [100, 88, 25]];
      pos.forEach(function (p) {
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="url(#ball-' + id + ')" filter="url(#sh-' + id + ')"/>';
        for (var i = 0; i < 38; i++) {
          var a = r() * Math.PI * 2, d = Math.sqrt(r()) * (p[2] - 3);
          s += '<circle cx="' + f(p[0] + Math.cos(a) * d) + '" cy="' + f(p[1] + Math.sin(a) * d) + '" r="' + f(1.6 + r() * 1.2) + '" fill="#E07B0B" opacity=".45"/>';
        }
        s += '<ellipse cx="' + (p[0] - 3) + '" cy="' + (p[1] - p[2] + 4) + '" rx="5" ry="3" fill="#F5E6C8" stroke="#C9A36A" stroke-width=".7"/>';
      });
      return s;
    },
    sesameball: function (id, r) {
      var s = "", pos = [[74, 116, 24], [126, 116, 24], [100, 88, 25]];
      pos.forEach(function (p) {
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="url(#dark-' + id + ')" filter="url(#sh-' + id + ')"/>';
        for (var i = 0; i < 46; i++) {
          var a = r() * Math.PI * 2, d = Math.sqrt(r()) * (p[2] - 3);
          s += '<ellipse cx="' + f(p[0] + Math.cos(a) * d) + '" cy="' + f(p[1] + Math.sin(a) * d) + '" rx="1.9" ry="1" transform="rotate(' + f(r() * 180) + ' ' + f(p[0] + Math.cos(a) * d) + ' ' + f(p[1] + Math.sin(a) * d) + ')" fill="#FFF3D6"/>';
        }
      });
      return s;
    },
    biscuit: function (id, r) {
      var s = "", pos = [[70, 112], [130, 112], [100, 92], [100, 132]];
      pos.forEach(function (p) {
        s += '<g filter="url(#sh-' + id + ')"><ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="27" ry="18" fill="url(#pale-' + id + ')" stroke="#D99A3E" stroke-width="1.5"/></g>';
        s += '<path d="M' + (p[0] - 8) + ' ' + p[1] + ' L' + (p[0] + 8) + ' ' + p[1] + ' M' + p[0] + ' ' + (p[1] - 5) + ' L' + p[0] + ' ' + (p[1] + 5) + '" stroke="#D08A2C" stroke-width="2" stroke-linecap="round"/>';
        for (var i = 0; i < 6; i++) s += '<circle cx="' + f(p[0] - 18 + r() * 36) + '" cy="' + f(p[1] - 10 + r() * 20) + '" r="1.1" fill="#C27A20" opacity=".7"/>';
      });
      return s;
    },
    disc: function (id, r) {
      var s = "", pos = [[100, 128, 34], [100, 112, 34], [100, 96, 34]];
      pos.forEach(function (p, idx) {
        s += '<ellipse cx="' + p[0] + '" cy="' + (p[1] + 4) + '" rx="' + p[2] + '" ry="' + (p[2] * 0.5) + '" fill="#4A2208"/>' +
          '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + p[2] + '" ry="' + (p[2] * 0.5) + '" fill="url(#dark-' + id + ')" filter="url(#sh-' + id + ')"/>';
        if (idx === 2) {
          for (var i = 0; i < 40; i++) {
            var a = r() * Math.PI * 2, d = Math.sqrt(r()) * (p[2] - 4);
            s += '<ellipse cx="' + f(p[0] + Math.cos(a) * d) + '" cy="' + f(p[1] + Math.sin(a) * d * 0.5) + '" rx="1.8" ry=".9" fill="#FFF1CF"/>';
          }
        }
      });
      return s;
    },
    crescent: function (id) {
      var s = "", pos = [[74, 110, -10], [128, 112, 12], [100, 132, 0]];
      pos.forEach(function (p) {
        var scallop = "";
        for (var i = 0; i <= 10; i++) {
          var a = Math.PI + (i / 10) * Math.PI;
          scallop += '<circle cx="' + f(p[0] + Math.cos(a) * 30) + '" cy="' + f(p[1] + Math.sin(a) * 22) + '" r="3.4" fill="#F0C27A" stroke="#C98A3A" stroke-width=".8"/>';
        }
        s += '<g transform="rotate(' + p[2] + ' ' + p[0] + ' ' + p[1] + ')" filter="url(#sh-' + id + ')">' +
          '<path d="M' + (p[0] - 30) + ' ' + p[1] + ' A30 22 0 0 1 ' + (p[0] + 30) + ' ' + p[1] + ' Z" fill="url(#pale-' + id + ')" stroke="#C98A3A" stroke-width="1.4"/>' +
          scallop + '</g>';
      });
      return s;
    },
    curryleaf: function (id, r) {
      var s = '<path d="M38 128 Q100 52 162 128 Z" fill="url(#podi-' + id + ')" filter="url(#sh-' + id + ')"/>';
      for (var i = 0; i < 90; i++) {
        var x = 50 + r() * 100, y = 98 + r() * 28;
        s += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(0.6 + r()) + '" fill="' + (r() < 0.5 ? "#3B1E08" : "#E9C48A") + '" opacity=".55"/>';
      }
      s += leaf(48, 86, 0.9, -25, "#2F6B17") + leaf(130, 70, 0.8, 20, "#3F7D20") + leaf(140, 92, 0.7, -10, "#4E8F28") + leaf(66, 70, 0.65, -60, "#3F7D20");
      return s;
    },
    moringa: function (id, r) {
      var s = '<path d="M38 128 Q100 52 162 128 Z" fill="url(#green-' + id + ')" filter="url(#sh-' + id + ')"/>';
      for (var i = 0; i < 90; i++) {
        var x = 50 + r() * 100, y = 98 + r() * 28;
        s += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(0.6 + r()) + '" fill="' + (r() < 0.5 ? "#2F3D0E" : "#C9D88A") + '" opacity=".55"/>';
      }
      var stem = '<path d="M132 58 Q150 74 160 100" stroke="#5B7A1E" stroke-width="2" fill="none"/>';
      var leaves = "";
      for (var k = 0; k < 7; k++) {
        var t = k / 6, x2 = 132 + t * 28, y2 = 58 + t * 42 - Math.sin(t * Math.PI) * 6;
        leaves += '<ellipse cx="' + f(x2 - 6) + '" cy="' + f(y2) + '" rx="5.5" ry="3.5" fill="#6FA03A"/>' +
          '<ellipse cx="' + f(x2 + 6) + '" cy="' + f(y2 - 2) + '" rx="5.5" ry="3.5" fill="#86B84B"/>';
      }
      s += stem + leaves + chilli(44, 96, -25);
      return s;
    }
  };

  const SwastikArt = {
    svg: function (product) {
      var id = product.id;
      var paint = painters[product.art] || painters.ball;
      return '<svg class="food-art" viewBox="0 0 200 200" role="img" aria-label="' + product.name + ' illustration">' +
        defs(id) + plate(id) + paint(id, rng(id)) + '</svg>';
    },
    media: function (product) {
      if (product.image) {
        return '<img class="food-photo" src="' + product.image + '" alt="' + product.name + '" loading="lazy">';
      }
      return this.svg(product);
    }
  };
export default SwastikArt;
